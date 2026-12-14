using System.Net;
using System.Text;
using System.Text.Json;
using DentalClinic.Application.Features.Appointments;
using DentalClinic.Application.Features.Doctors;
using DentalClinic.Application.Features.SmartAssistant;
using DentalClinic.Application.Interfaces;
using DentalClinic.Infrastructure.Services;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace DentalClinic.Tests.Unit;

public class GeminiChatClientTests
{
    private const string FakeSecretKey = "TEST_FAKE_GEMINI_KEY_999888777";

    private sealed class SequenceHttpHandler : HttpMessageHandler
    {
        private readonly Queue<Func<HttpRequestMessage, string?, CancellationToken, Task<HttpResponseMessage>>> _responses;
        public List<(HttpRequestMessage Request, string? Body)> CapturedRequests { get; } = [];

        public SequenceHttpHandler(params Func<HttpRequestMessage, string?, CancellationToken, Task<HttpResponseMessage>>[] handlers)
        {
            _responses = new Queue<Func<HttpRequestMessage, string?, CancellationToken, Task<HttpResponseMessage>>>(handlers);
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            string? body = request.Content is not null ? await request.Content.ReadAsStringAsync(cancellationToken) : null;
            CapturedRequests.Add((request, body));

            if (_responses.Count == 0)
                throw new InvalidOperationException("No mocked HTTP response remaining.");

            var handler = _responses.Dequeue();
            return await handler(request, body, cancellationToken);
        }
    }

    private static GeminiChatClient CreateClient(
        HttpMessageHandler handler,
        string? apiKey = FakeSecretKey,
        string apiMode = "Interactions",
        string model = "gemini-3.5-flash-lite",
        int timeoutSeconds = 10)
    {
        var http = new HttpClient(handler);
        var opts = Options.Create(new GeminiOptions
        {
            ApiKey = apiKey ?? string.Empty,
            Model = model,
            ApiMode = apiMode,
            BaseUrl = "https://generativelanguage.googleapis.com",
            TimeoutSeconds = timeoutSeconds,
            MaxOutputTokens = 512,
            EnableGoogleSearchGrounding = false
        });
        return new GeminiChatClient(http, opts, NullLogger<GeminiChatClient>.Instance);
    }

    private static IReadOnlyList<GeminiFunctionDeclaration> SampleAllowlistTools() =>
    [
        new GeminiFunctionDeclaration(AssistantToolNames.SearchDentists, "Search active dentists", new { type = "object" }),
        new GeminiFunctionDeclaration(AssistantToolNames.GetAvailableSlots, "Get live slots", new { type = "object" }),
        new GeminiFunctionDeclaration(AssistantToolNames.CreateAppointment, "Book appointment", new { type = "object" }),
        new GeminiFunctionDeclaration(AssistantToolNames.GetMyAppointmentStatus, "Get patient status", new { type = "object" })
    ];

    [Fact]
    public async Task InteractionsApi_SendsHeaderKey_StrictFourTools_NoSearchGrounding_AndChainsFunctionCall()
    {
        var handler = new SequenceHttpHandler(
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""
                {
                  "id": "inter_step_1",
                  "outputs": [
                    {
                      "type": "function_call",
                      "id": "call_search_1",
                      "name": "SearchDentists",
                      "arguments": { "specialty": "Orthodontics" }
                    }
                  ]
                }
                """, Encoding.UTF8, "application/json")
            }),
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""
                {
                  "id": "inter_step_2",
                  "outputs": [
                    {
                      "type": "text",
                      "text": "Found Dr. Nadia Samir specializing in Orthodontics."
                    }
                  ]
                }
                """, Encoding.UTF8, "application/json")
            }));

        var client = CreateClient(handler, apiMode: "Interactions", model: "gemini-3.5-flash-lite");
        Assert.True(client.IsConfigured);

        // Turn 1: user message -> function_call
        var turn1 = await client.SendTurnAsync(new GeminiTurnInput(
            SystemInstruction: "You are MediCare Smart Dental Assistant.",
            UserMessage: "I need an orthodontist",
            PreviousInteractionId: null,
            History: [],
            Tools: SampleAllowlistTools()));

        Assert.True(turn1.Succeeded);
        Assert.Equal("inter_step_1", turn1.InteractionId);
        Assert.Single(turn1.FunctionCalls);
        Assert.Equal("call_search_1", turn1.FunctionCalls[0].CallId);
        Assert.Equal(AssistantToolNames.SearchDentists, turn1.FunctionCalls[0].Name);
        Assert.Equal("Orthodontics", turn1.FunctionCalls[0].Arguments.GetProperty("specialty").GetString());

        // Turn 2: send function_result with previous_interaction_id -> final text
        var turn2 = await client.SendTurnAsync(new GeminiTurnInput(
            SystemInstruction: "You are MediCare Smart Dental Assistant.",
            UserMessage: null,
            PreviousInteractionId: turn1.InteractionId,
            History: [],
            Tools: SampleAllowlistTools(),
            FunctionResults: [new GeminiFunctionResultInput("call_search_1", "SearchDentists", "{\"count\":1}")],
            PreviousModelCalls: turn1.FunctionCalls));

        Assert.True(turn2.Succeeded);
        Assert.Equal("inter_step_2", turn2.InteractionId);
        Assert.Contains("Dr. Nadia Samir", turn2.Text);

        // Verify wire-level security & schema on both HTTP requests
        Assert.Equal(2, handler.CapturedRequests.Count);
        var (req1, body1) = handler.CapturedRequests[0];
        Assert.Equal("https://generativelanguage.googleapis.com/v1beta/interactions", req1.RequestUri!.ToString());
        Assert.DoesNotContain(FakeSecretKey, req1.RequestUri.ToString());
        Assert.Equal(FakeSecretKey, req1.Headers.GetValues("x-goog-api-key").Single());

        using var doc1 = JsonDocument.Parse(body1!);
        Assert.Equal("gemini-3.5-flash-lite", doc1.RootElement.GetProperty("model").GetString());
        Assert.False(doc1.RootElement.TryGetProperty("background", out _));
        var tools = doc1.RootElement.GetProperty("tools").EnumerateArray().ToList();
        Assert.Equal(4, tools.Count);
        var toolNames = tools.Select(t => t.GetProperty("name").GetString()).ToHashSet();
        Assert.Contains(AssistantToolNames.SearchDentists, toolNames);
        Assert.Contains(AssistantToolNames.GetAvailableSlots, toolNames);
        Assert.Contains(AssistantToolNames.CreateAppointment, toolNames);
        Assert.Contains(AssistantToolNames.GetMyAppointmentStatus, toolNames);
        Assert.DoesNotContain("google_search", body1!, StringComparison.OrdinalIgnoreCase);

        var (_, body2) = handler.CapturedRequests[1];
        using var doc2 = JsonDocument.Parse(body2!);
        Assert.Equal("gemini-3.5-flash-lite", doc2.RootElement.GetProperty("model").GetString());
        Assert.False(doc2.RootElement.TryGetProperty("background", out _));
        Assert.Equal("inter_step_1", doc2.RootElement.GetProperty("previous_interaction_id").GetString());
        var inputArr = doc2.RootElement.GetProperty("input").EnumerateArray().ToList();
        Assert.Single(inputArr);
        Assert.Equal("function_result", inputArr[0].GetProperty("type").GetString());
        Assert.Equal("call_search_1", inputArr[0].GetProperty("call_id").GetString());
    }

    [Fact]
    public async Task GenerateContentMode_ParsesFunctionCall_AndFinalText()
    {
        var handler = new SequenceHttpHandler(
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""
                {
                  "candidates": [
                    {
                      "content": {
                        "parts": [
                          {
                            "functionCall": {
                              "name": "GetAvailableSlots",
                              "args": { "dentistId": 2, "date": "2027-01-10" }
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
                """, Encoding.UTF8, "application/json")
            }));

        var client = CreateClient(handler, apiMode: "GenerateContent", model: "gemini-3.5-flash-lite");
        var res = await client.SendTurnAsync(new GeminiTurnInput(
            "System", "Check slots", null, [], SampleAllowlistTools()));

        Assert.True(res.Succeeded);
        Assert.Single(res.FunctionCalls);
        Assert.Equal("GetAvailableSlots", res.FunctionCalls[0].Name);
        Assert.Equal(2, res.FunctionCalls[0].Arguments.GetProperty("dentistId").GetInt32());
        Assert.Contains("/v1beta/models/gemini-3.5-flash-lite:generateContent", handler.CapturedRequests[0].Request.RequestUri!.ToString());
    }

    [Fact]
    public async Task InteractionsApi_MultiTurnFourFunctionWorkflow_ParsesModelOutputAndToolCallWrappers_WithoutBackgroundFlag()
    {
        var handler = new SequenceHttpHandler(
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""
                {
                  "id": "inter_mt_1",
                  "status": "requires_action",
                  "outputs": [
                    {
                      "type": "tool_call",
                      "id": "call_1",
                      "function_call": {
                        "name": "SearchDentists",
                        "args": { "specialty": "Orthodontics" }
                      }
                    }
                  ]
                }
                """, Encoding.UTF8, "application/json")
            }),
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""
                {
                  "id": "inter_mt_2",
                  "status": "requires_action",
                  "outputs": [
                    {
                      "type": "function_call",
                      "id": "call_2",
                      "name": "GetAvailableSlots",
                      "arguments": { "dentistId": 3, "date": "2026-12-22" }
                    }
                  ]
                }
                """, Encoding.UTF8, "application/json")
            }),
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""
                {
                  "id": "inter_mt_3",
                  "status": "completed",
                  "outputs": [
                    {
                      "type": "model_output",
                      "role": "model",
                      "content": [
                        {
                          "type": "text",
                          "text": "Dr. Nadia Samir has 10:00 AM available on 2026-12-22."
                        }
                      ]
                    }
                  ]
                }
                """, Encoding.UTF8, "application/json")
            }));

        var client = CreateClient(handler, apiMode: "Interactions", model: "gemini-3.5-flash-lite");

        var t1 = await client.SendTurnAsync(new GeminiTurnInput("Sys", "Find orthodontist", null, [], SampleAllowlistTools()));
        Assert.True(t1.Succeeded);
        Assert.Single(t1.FunctionCalls);
        Assert.Equal(AssistantToolNames.SearchDentists, t1.FunctionCalls[0].Name);

        var t2 = await client.SendTurnAsync(new GeminiTurnInput("Sys", null, t1.InteractionId, [], SampleAllowlistTools(),
            [new GeminiFunctionResultInput("call_1", AssistantToolNames.SearchDentists, "{\"dentists\":[{\"dentistId\":3}]}")],
            t1.FunctionCalls));
        Assert.True(t2.Succeeded);
        Assert.Single(t2.FunctionCalls);
        Assert.Equal(AssistantToolNames.GetAvailableSlots, t2.FunctionCalls[0].Name);

        var t3 = await client.SendTurnAsync(new GeminiTurnInput("Sys", null, t2.InteractionId, [], SampleAllowlistTools(),
            [new GeminiFunctionResultInput("call_2", AssistantToolNames.GetAvailableSlots, "{\"slots\":[{\"displayTime\":\"10:00 AM\"}]}")],
            t2.FunctionCalls));
        Assert.True(t3.Succeeded);
        Assert.Empty(t3.FunctionCalls);
        Assert.Contains("10:00 AM", t3.Text);

        Assert.Equal(3, handler.CapturedRequests.Count);
        foreach (var (_, body) in handler.CapturedRequests)
        {
            using var doc = JsonDocument.Parse(body!);
            Assert.Equal("gemini-3.5-flash-lite", doc.RootElement.GetProperty("model").GetString());
            Assert.False(doc.RootElement.TryGetProperty("background", out _));
        }
    }

    [Fact]
    public async Task RateLimit429_RetriesOnce_ThenFailsGracefullyWithoutKeyLeak()
    {
        var handler = new SequenceHttpHandler(
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.TooManyRequests)),
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.TooManyRequests)));

        var client = CreateClient(handler);
        var res = await client.SendTurnAsync(new GeminiTurnInput("System", "Hello", null, [], SampleAllowlistTools()));

        Assert.False(res.Succeeded);
        Assert.True(res.IsRateLimited);
        Assert.Equal("HTTP_429", res.ErrorCode);
        Assert.Equal(2, handler.CapturedRequests.Count);
        Assert.DoesNotContain(FakeSecretKey, res.ErrorCode ?? string.Empty);
    }

    [Fact]
    public async Task Transient503_RecoversOnSecondAttempt()
    {
        var handler = new SequenceHttpHandler(
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)),
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("""{"id":"ok_1","outputs":[{"type":"text","text":"Recovered!"}]}""", Encoding.UTF8, "application/json")
            }));

        var client = CreateClient(handler);
        var res = await client.SendTurnAsync(new GeminiTurnInput("System", "Hi", null, [], SampleAllowlistTools()));

        Assert.True(res.Succeeded);
        Assert.Equal("Recovered!", res.Text);
        Assert.Equal(2, handler.CapturedRequests.Count);
    }

    [Fact]
    public async Task MalformedJson_AndUnconfiguredKey_FailSafely()
    {
        var badJsonHandler = new SequenceHttpHandler(
            (_, _, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{not-valid-json", Encoding.UTF8, "application/json")
            }));

        var client = CreateClient(badJsonHandler);
        var res = await client.SendTurnAsync(new GeminiTurnInput("System", "Hi", null, [], SampleAllowlistTools()));
        Assert.False(res.Succeeded);
        Assert.Equal("MalformedResponse", res.ErrorCode);

        // Placeholder / empty key makes ZERO HTTP calls
        var unconfiguredHandler = new SequenceHttpHandler();
        var unconfiguredClient = CreateClient(unconfiguredHandler, apiKey: "YOUR_GEMINI_API_KEY");
        Assert.False(unconfiguredClient.IsConfigured);
        var notCfg = await unconfiguredClient.SendTurnAsync(new GeminiTurnInput("System", "Hi", null, [], SampleAllowlistTools()));
        Assert.False(notCfg.Succeeded);
        Assert.Equal("NotConfigured", notCfg.ErrorCode);
        Assert.Empty(unconfiguredHandler.CapturedRequests);
    }

    [Fact]
    public async Task Timeout_ReturnsCleanTimeoutResult()
    {
        var slowHandler = new SequenceHttpHandler(async (_, _, ct) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(15), ct);
            return new HttpResponseMessage(HttpStatusCode.OK);
        });

        var client = CreateClient(slowHandler, timeoutSeconds: 5);
        var res = await client.SendTurnAsync(new GeminiTurnInput("System", "Hi", null, [], SampleAllowlistTools()));

        Assert.False(res.Succeeded);
        Assert.True(res.IsTimeout);
        Assert.Equal("Timeout", res.ErrorCode);
    }
}
