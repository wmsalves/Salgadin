namespace Salgadin.Models;

public class UserWhatsAppAccount : IEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User? User { get; set; }
    public string PhoneNumber { get; set; } = string.Empty;
    public string? WhatsAppId { get; set; }
    public bool IsActive { get; set; } = true;
    /// <summary>Quando o codigo de vinculo chegou deste numero pelo WhatsApp (prova de posse).</summary>
    public DateTime? VerifiedAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}
