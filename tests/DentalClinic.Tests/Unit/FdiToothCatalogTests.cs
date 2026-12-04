using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;

namespace DentalClinic.Tests.Unit;

public class FdiToothCatalogTests
{
    [Fact]
    public void Catalog_ShouldContainExactly52ValidFdiTeeth()
    {
        var all = FdiToothCatalog.All;

        Assert.Equal(52, all.Count);
        Assert.Equal(32, all.Count(t => t.DentitionType == DentitionType.Permanent));
        Assert.Equal(20, all.Count(t => t.DentitionType == DentitionType.Deciduous));
    }

    [Theory]
    [InlineData(11, true)]
    [InlineData(48, true)]
    [InlineData(51, true)]
    [InlineData(85, true)]
    [InlineData(19, false)]
    [InlineData(56, false)]
    [InlineData(99, false)]
    public void IsValidTooth_ValidatesPermanentAndDeciduousRanges(byte code, bool expected)
    {
        Assert.Equal(expected, FdiToothCatalog.IsValidTooth(code));
    }

    [Fact]
    public void ParseSurfaces_RejectsOcclusalOnAnteriorTooth()
    {
        Assert.Throws<DomainException>(() => FdiToothCatalog.ParseSurfaces(11, "MO"));
    }

    [Fact]
    public void ParseSurfaces_RejectsIncisalOnPosteriorTooth()
    {
        Assert.Throws<DomainException>(() => FdiToothCatalog.ParseSurfaces(36, "MI"));
    }

    [Fact]
    public void ParseSurfaces_NormalizesCanonicalOrder()
    {
        var parsed = FdiToothCatalog.ParseSurfaces(36, "dom");
        Assert.True(parsed.Mesial);
        Assert.True(parsed.Distal);
        Assert.True(parsed.OcclusalIncisal);
        Assert.Equal("MOD", parsed.Normalized);
    }
}
