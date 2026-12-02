using System.Security.Cryptography;
using System.Text;

namespace Salgadin.Services.WhatsApp;

/// <summary>
/// Confere o cabecalho X-Hub-Signature-256 ("sha256=&lt;hex&gt;") que a Meta envia:
/// HMAC-SHA256 do corpo bruto da requisicao com o App Secret.
/// </summary>
public static class WhatsAppWebhookSignature
{
    private const string Prefix = "sha256=";

    public static bool IsValid(byte[] body, string? signatureHeader, string? appSecret)
    {
        if (string.IsNullOrWhiteSpace(appSecret) ||
            string.IsNullOrWhiteSpace(signatureHeader) ||
            !signatureHeader.StartsWith(Prefix, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        byte[] received;
        try
        {
            received = Convert.FromHexString(signatureHeader[Prefix.Length..].Trim());
        }
        catch (FormatException)
        {
            return false;
        }

        var expected = HMACSHA256.HashData(Encoding.UTF8.GetBytes(appSecret), body);
        return CryptographicOperations.FixedTimeEquals(expected, received);
    }

    /// <summary>Comparacao em tempo constante para o verify token do GET.</summary>
    public static bool TokenMatches(string? received, string? expected)
    {
        if (string.IsNullOrEmpty(received) || string.IsNullOrEmpty(expected))
        {
            return false;
        }

        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(received),
            Encoding.UTF8.GetBytes(expected));
    }
}
