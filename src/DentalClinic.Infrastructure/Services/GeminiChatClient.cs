using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using DentalClinic.Application.Features.SmartAssistant;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace DentalClinic.Infrastructure.Services;

/// <summary>
/// Secure HttpClient-based Google Gemini REST client supporting both the official
/// Interactions API (POST /v1beta/interactions) and GenerateContent API
/// (POST /v1beta/models/{model}:generateContent) with strict function-calling only,
/// no external Google Search grounding, bounded timeouts, and zero API key logging.
/// </summary>
public sealed class GeminiChatClient : IGeminiChatClient
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly HttpClient _http;
    private readonly GeminiOptions _options;
    private readonly ILogger<GeminiChatClient> _logger;

    public GeminiChatClient(
        HttpClient http,
        IOptions<GeminiOptions> options,
        ILogger<GeminiChatClient> logger)
    {
        _http = http;
        _options = options.Value;
        _logger = logger;
    }

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(_options.ApiKey) &&
        !_options.ApiKey.StartsWith("YOUR_", StringComparison.OrdinalIgnoreCase) &&
        !_options.ApiKey.StartsWith("<", StringComparison.OrdinalIgnoreCase);

    public string ActiveModel => string.IsNullOrWhiteSpace(_options.Model) ? "gemini-3.5-flash-lite" : _options.Model.Trim();

    public string ActiveApiMode => string.Equals(_options.ApiMode, "GenerateContent", StringComparison.OrdinalIgnoreCase)
        ? "GenerateContent"
        : "Interactions";

    public async Task<GeminiTurnResult> SendTurnAsync(GeminiTurnInput input, CancellationToken ct = default)
    {
        if (!IsConfigured)
        {
            return new GeminiTurnResult(false, null, null, [], ErrorCode: "NotConfigured");
        }

        var timeoutSeconds = Math.Clamp(_options.TimeoutSeconds, 5, 60);
        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(timeoutSeconds));

        try
        {
            if (ActiveApiMode == "GenerateContent")
            {
                return await SendGenerateContentAsync(input, timeoutCts.Token);
            }

            return await SendInteractionsAsync(input, timeoutCts.Token);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning("Gemini API call timed out after {TimeoutSeconds}s (Model: {Model}, Mode: {Mode}).",
                timeoutSeconds, ActiveModel, ActiveApiMode);
            return new GeminiTurnResult(false, null, null, [], IsTimeout: true, ErrorCode: "Timeout");
        }
        catch (HttpRequestException ex)
        {
            _logger.LogWarning(ex, "Gemini API HTTP transport error (Model: {Model}, Mode: {Mode}).",
                ActiveModel, ActiveApiMode);
            return new GeminiTurnResult(false, null, null, [], ErrorCode: "NetworkError");
        }
        catch (JsonException ex)
        {
            _logger.LogWarning(ex, "Gemini API returned malformed JSON (Model: {Model}, Mode: {Mode}).",
                ActiveModel, ActiveApiMode);
            return new GeminiTurnResult(false, null, null, [], ErrorCode: "MalformedResponse");
        }
    }

    private string ValidateAndGetBaseUrl()
    {
        var raw = _options.BaseUrl?.Trim();
        if (string.IsNullOrWhiteSpace(raw) ||
            !Uri.TryCreate(raw, UriKind.Absolute, out var uri) ||
            !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Gemini:BaseUrl must be a valid HTTPS absolute URL.");
        }

        return raw.TrimEnd('/');
    }

    private async Task<GeminiTurnResult> SendInteractionsAsync(GeminiTurnInput input, CancellationToken ct)
    {
        var baseUrl = ValidateAndGetBaseUrl();
        var url = $"{baseUrl}/v1beta/interactions";

        object payloadInput;
        if (input.FunctionResults is { Count: > 0 })
        {
            payloadInput = input.FunctionResults.Select(fr => new Dictionary<string, object?>
            {
                ["type"] = "function_result",
                ["call_id"] = fr.CallId,
                ["name"] = fr.Name,
                ["result"] = new[]
                {
                    new Dictionary<string, object?>
                    {
                        ["type"] = "text",
                        ["text"] = fr.ResultJson
                    }
                }
            }).ToArray();
        }
        else
        {
            payloadInput = input.UserMessage ?? string.Empty;
        }

        // Strict function-only tools array (Google Search grounding intentionally disabled)
        var toolsPayload = input.Tools.Select(t => new Dictionary<string, object?>
        {
            ["type"] = "function",
            ["name"] = t.Name,
            ["description"] = t.Description,
            ["parameters"] = t.ParametersSchema
        }).ToArray();

        var body = new Dictionary<string, object?>
        {
            ["model"] = ActiveModel,
            ["system_instruction"] = input.SystemInstruction,
            ["input"] = payloadInput,
            ["tools"] = toolsPayload,
            ["generation_config"] = new Dictionary<string, object?>
            {
                ["max_output_tokens"] = Math.Clamp(_options.MaxOutputTokens, 128, 2048),
                ["temperature"] = 0.25
            }
        };

        if (!string.IsNullOrWhiteSpace(input.PreviousInteractionId))
        {
            body["previous_interaction_id"] = input.PreviousInteractionId;
        }

        using var response = await PostWithSafeSingleRetryAsync(url, body, ct);
        if (!response.IsSuccessStatusCode)
        {
            return MapHttpFailure(response.StatusCode);
        }

        var rawJson = await response.Content.ReadAsStringAsync(ct);
        return ParseInteractionsResponse(rawJson);
    }

    private async Task<GeminiTurnResult> SendGenerateContentAsync(GeminiTurnInput input, CancellationToken ct)
    {
        var baseUrl = ValidateAndGetBaseUrl();
        var url = $"{baseUrl}/v1beta/models/{Uri.EscapeDataString(ActiveModel)}:generateContent";

        var contents = new List<object>();
        foreach (var h in input.History.TakeLast(Math.Clamp(_options.MaxConversationTurns, 2, 20)))
        {
            contents.Add(new
            {
                role = h.Role == "assistant" ? "model" : "user",
                parts = new object[] { new { text = h.Text } }
            });
        }

        if (!string.IsNullOrWhiteSpace(input.UserMessage) &&
            (input.History.Count == 0 || !string.Equals(input.History[^1].Text, input.UserMessage, StringComparison.Ordinal)))
        {
            contents.Add(new
            {
                role = "user",
                parts = new object[] { new { text = input.UserMessage } }
            });
        }

        if (input.PreviousModelCalls is { Count: > 0 } && input.FunctionResults is { Count: > 0 })
        {
            // Pair calls with results by CallId when multiple sequential tool rounds were flattened,
            // preserving full multi-round model/user turn alternation for Gemini GenerateContent.
            var resultsByCallId = input.FunctionResults.ToDictionary(fr => fr.CallId, StringComparer.Ordinal);
            bool allMatchedById = input.PreviousModelCalls.All(fc => resultsByCallId.ContainsKey(fc.CallId));

            if (allMatchedById && input.PreviousModelCalls.Count > 1)
            {
                foreach (var fc in input.PreviousModelCalls)
                {
                    var fr = resultsByCallId[fc.CallId];
                    contents.Add(new
                    {
                        role = "model",
                        parts = new object[]
                        {
                            new
                            {
                                functionCall = new { name = fc.Name, args = fc.Arguments }
                            }
                        }
                    });
                    using var doc = JsonDocument.Parse(fr.ResultJson);
                    contents.Add(new
                    {
                        role = "user",
                        parts = new object[]
                        {
                            new
                            {
                                functionResponse = new { name = fr.Name, response = doc.RootElement.Clone() }
                            }
                        }
                    });
                }
            }
            else
            {
                contents.Add(new
                {
                    role = "model",
                    parts = input.PreviousModelCalls.Select(fc => new
                    {
                        functionCall = new
                        {
                            name = fc.Name,
                            args = fc.Arguments
                        }
                    }).ToArray()
                });

                contents.Add(new
                {
                    role = "user",
                    parts = input.FunctionResults.Select(fr =>
                    {
                        using var doc = JsonDocument.Parse(fr.ResultJson);
                        return new
                        {
                            functionResponse = new
                            {
                                name = fr.Name,
                                response = doc.RootElement.Clone()
                            }
                        };
                    }).ToArray()
                });
            }
        }

        var body = new Dictionary<string, object?>
        {
            ["systemInstruction"] = new { parts = new[] { new { text = input.SystemInstruction } } },
            ["contents"] = contents,
            ["tools"] = new[]
            {
                new
                {
                    functionDeclarations = input.Tools.Select(t => new
                    {
                        name = t.Name,
                        description = t.Description,
                        parameters = t.ParametersSchema
                    }).ToArray()
                }
            },
            ["generationConfig"] = new
            {
                maxOutputTokens = Math.Clamp(_options.MaxOutputTokens, 128, 2048),
                temperature = 0.25
            }
        };

        using var response = await PostWithSafeSingleRetryAsync(url, body, ct);
        if (!response.IsSuccessStatusCode)
        {
            return MapHttpFailure(response.StatusCode);
        }

        var rawJson = await response.Content.ReadAsStringAsync(ct);
        return ParseGenerateContentResponse(rawJson);
    }

    private async Task<HttpResponseMessage> PostWithSafeSingleRetryAsync(
        string url,
        object payload,
        CancellationToken ct)
    {
        var json = JsonSerializer.Serialize(payload, JsonOpts);

        for (int attempt = 0; attempt < 2; attempt++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, url)
            {
                Content = new StringContent(json, Encoding.UTF8, "application/json")
            };
            // API key sent strictly via request header — never in query string or logs
            req.Headers.TryAddWithoutValidation("x-goog-api-key", _options.ApiKey);

            var resp = await _http.SendAsync(req, ct);
            if (attempt == 0 && (resp.StatusCode == HttpStatusCode.TooManyRequests || resp.StatusCode == HttpStatusCode.ServiceUnavailable))
            {
                var delay = TimeSpan.FromMilliseconds(600);
                if (resp.StatusCode == HttpStatusCode.TooManyRequests && resp.Headers.RetryAfter?.Delta is TimeSpan retryDelta && retryDelta > TimeSpan.Zero)
                {
                    delay = retryDelta > TimeSpan.FromSeconds(2) ? TimeSpan.FromSeconds(2) : retryDelta;
                }
                resp.Dispose();
                await Task.Delay(delay, ct);
                continue;
            }

            return resp;
        }

        throw new HttpRequestException("Gemini request retry loop exited unexpectedly.");
    }

    private GeminiTurnResult MapHttpFailure(HttpStatusCode statusCode)
    {
        var codeInt = (int)statusCode;
        _logger.LogWarning("Gemini API returned HTTP {StatusCode} (Model: {Model}, Mode: {Mode}).",
            codeInt, ActiveModel, ActiveApiMode);

        return new GeminiTurnResult(
            Succeeded: false,
            InteractionId: null,
            Text: null,
            FunctionCalls: [],
            IsRateLimited: statusCode == HttpStatusCode.TooManyRequests,
            IsTimeout: statusCode == HttpStatusCode.RequestTimeout || statusCode == HttpStatusCode.GatewayTimeout,
            ErrorCode: $"HTTP_{codeInt}");
    }

    private static GeminiTurnResult ParseInteractionsResponse(string rawJson)
    {
        using var doc = JsonDocument.Parse(rawJson);
        var root = doc.RootElement;

        string? interactionId = root.TryGetProperty("id", out var idEl) && idEl.ValueKind == JsonValueKind.String
            ? idEl.GetString()
            : null;

        var textParts = new List<string>();
        var calls = new List<GeminiFunctionCall>();

        // Official Interactions API uses "outputs" (and some versions expose "steps")
        JsonElement itemsArray = default;
        bool hasItems = (root.TryGetProperty("outputs", out itemsArray) && itemsArray.ValueKind == JsonValueKind.Array)
                     || (root.TryGetProperty("steps", out itemsArray) && itemsArray.ValueKind == JsonValueKind.Array);

        if (hasItems)
        {
            int idx = 0;
            foreach (var item in itemsArray.EnumerateArray())
            {
                ExtractInteractionOutputItem(item, ref idx, textParts, calls);
            }
        }

        if (textParts.Count == 0 && root.TryGetProperty("output_text", out var outText) && outText.ValueKind == JsonValueKind.String)
        {
            var val = outText.GetString();
            if (!string.IsNullOrWhiteSpace(val))
                textParts.Add(val);
        }

        return new GeminiTurnResult(
            Succeeded: true,
            InteractionId: interactionId,
            Text: textParts.Count > 0 ? string.Join("\n", textParts) : null,
            FunctionCalls: calls);
    }

    private static void ExtractInteractionOutputItem(
        JsonElement item,
        ref int idx,
        List<string> textParts,
        List<GeminiFunctionCall> calls)
    {
        idx++;
        var type = item.TryGetProperty("type", out var tEl) && tEl.ValueKind == JsonValueKind.String
            ? tEl.GetString()
            : null;

        if (string.Equals(type, "text", StringComparison.OrdinalIgnoreCase))
        {
            if (item.TryGetProperty("text", out var txtEl) && txtEl.ValueKind == JsonValueKind.String)
            {
                var textVal = txtEl.GetString();
                if (!string.IsNullOrWhiteSpace(textVal))
                    textParts.Add(textVal);
            }
            return;
        }

        if (string.Equals(type, "function_call", StringComparison.OrdinalIgnoreCase))
        {
            var callId = item.TryGetProperty("id", out var cId) && cId.ValueKind == JsonValueKind.String
                ? cId.GetString()!
                : $"call_{idx}";
            var name = item.TryGetProperty("name", out var nEl) && nEl.ValueKind == JsonValueKind.String
                ? nEl.GetString()!
                : string.Empty;

            JsonElement args = default;
            bool hasArgs = item.TryGetProperty("arguments", out args) || item.TryGetProperty("args", out args);
            var clonedArgs = hasArgs
                ? args.Clone()
                : JsonDocument.Parse("{}").RootElement.Clone();

            if (!string.IsNullOrWhiteSpace(name))
            {
                calls.Add(new GeminiFunctionCall(callId, name, clonedArgs));
            }
            return;
        }

        // Support Interactions API tool_call wrapper: { "type": "tool_call", "function_call": { ... } }
        if (string.Equals(type, "tool_call", StringComparison.OrdinalIgnoreCase) &&
            item.TryGetProperty("function_call", out var nestedFc) &&
            nestedFc.ValueKind == JsonValueKind.Object)
        {
            var callId = (nestedFc.TryGetProperty("id", out var ncId) && ncId.ValueKind == JsonValueKind.String ? ncId.GetString() : null)
                         ?? (item.TryGetProperty("id", out var tcId) && tcId.ValueKind == JsonValueKind.String ? tcId.GetString() : null)
                         ?? $"call_{idx}";
            var name = nestedFc.TryGetProperty("name", out var nEl) && nEl.ValueKind == JsonValueKind.String
                ? nEl.GetString()!
                : string.Empty;
            JsonElement args = default;
            bool hasArgs = nestedFc.TryGetProperty("arguments", out args) || nestedFc.TryGetProperty("args", out args);
            var clonedArgs = hasArgs
                ? args.Clone()
                : JsonDocument.Parse("{}").RootElement.Clone();

            if (!string.IsNullOrWhiteSpace(name))
            {
                calls.Add(new GeminiFunctionCall(callId, name, clonedArgs));
            }
            return;
        }

        // Support Interactions API model_output container: { "type": "model_output", "content": [ ... ] }
        if (item.TryGetProperty("content", out var contentEl) && contentEl.ValueKind == JsonValueKind.Array)
        {
            foreach (var child in contentEl.EnumerateArray())
            {
                ExtractInteractionOutputItem(child, ref idx, textParts, calls);
            }
        }
    }

    private static GeminiTurnResult ParseGenerateContentResponse(string rawJson)
    {
        using var doc = JsonDocument.Parse(rawJson);
        var root = doc.RootElement;
        var textParts = new List<string>();
        var calls = new List<GeminiFunctionCall>();

        if (root.TryGetProperty("candidates", out var candidates) &&
            candidates.ValueKind == JsonValueKind.Array &&
            candidates.GetArrayLength() > 0)
        {
            var first = candidates[0];
            if (first.TryGetProperty("content", out var content) &&
                content.TryGetProperty("parts", out var parts) &&
                parts.ValueKind == JsonValueKind.Array)
            {
                int idx = 0;
                foreach (var part in parts.EnumerateArray())
                {
                    idx++;
                    if (part.TryGetProperty("text", out var txtEl) && txtEl.ValueKind == JsonValueKind.String)
                    {
                        var val = txtEl.GetString();
                        if (!string.IsNullOrWhiteSpace(val))
                            textParts.Add(val);
                    }
                    else if (part.TryGetProperty("functionCall", out var fcEl) && fcEl.ValueKind == JsonValueKind.Object)
                    {
                        var name = fcEl.TryGetProperty("name", out var nEl) ? nEl.GetString() ?? string.Empty : string.Empty;
                        var args = fcEl.TryGetProperty("args", out var aEl)
                            ? aEl.Clone()
                            : JsonDocument.Parse("{}").RootElement.Clone();
                        if (!string.IsNullOrWhiteSpace(name))
                        {
                            calls.Add(new GeminiFunctionCall($"gc_call_{idx}", name, args));
                        }
                    }
                }
            }
        }

        return new GeminiTurnResult(
            Succeeded: true,
            InteractionId: null,
            Text: textParts.Count > 0 ? string.Join("\n", textParts) : null,
            FunctionCalls: calls);
    }
}
