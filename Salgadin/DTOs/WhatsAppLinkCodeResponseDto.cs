namespace Salgadin.DTOs;

public class WhatsAppLinkCodeResponseDto
{
    public string Code { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }

    /// <summary>Numero do Salgadin para o link wa.me (null se nao configurado).</summary>
    public string? WhatsAppNumber { get; set; }
}
