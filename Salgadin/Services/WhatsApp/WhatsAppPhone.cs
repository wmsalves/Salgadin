namespace Salgadin.Services.WhatsApp;

public static class WhatsAppPhone
{
    /// <summary>Mascara para logs: mostra so o DDI e os 4 ultimos digitos.</summary>
    public static string Mask(string? phone)
    {
        var digits = new string((phone ?? string.Empty).Where(char.IsDigit).ToArray());
        if (digits.Length < 6)
        {
            return "***";
        }

        return $"+{digits[..2]}•••{digits[^4..]}";
    }
}
