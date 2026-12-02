using System.Text.Json.Serialization;

namespace Salgadin.DTOs;

/// <summary>
/// Recorte do payload de webhook da WhatsApp Cloud API: so o que o Salgadin usa.
/// Campos desconhecidos sao ignorados na desserializacao.
/// </summary>
public sealed class WhatsAppWebhookPayload
{
    [JsonPropertyName("object")]
    public string? Object { get; set; }

    [JsonPropertyName("entry")]
    public List<WhatsAppWebhookEntry> Entry { get; set; } = [];
}

public sealed class WhatsAppWebhookEntry
{
    [JsonPropertyName("changes")]
    public List<WhatsAppWebhookChange> Changes { get; set; } = [];
}

public sealed class WhatsAppWebhookChange
{
    [JsonPropertyName("field")]
    public string? Field { get; set; }

    [JsonPropertyName("value")]
    public WhatsAppWebhookValue? Value { get; set; }
}

public sealed class WhatsAppWebhookValue
{
    [JsonPropertyName("metadata")]
    public WhatsAppWebhookMetadata? Metadata { get; set; }

    [JsonPropertyName("messages")]
    public List<WhatsAppWebhookMessage> Messages { get; set; } = [];
}

public sealed class WhatsAppWebhookMetadata
{
    [JsonPropertyName("phone_number_id")]
    public string? PhoneNumberId { get; set; }
}

public sealed class WhatsAppWebhookMessage
{
    [JsonPropertyName("from")]
    public string? From { get; set; }

    [JsonPropertyName("id")]
    public string? Id { get; set; }

    [JsonPropertyName("type")]
    public string? Type { get; set; }

    [JsonPropertyName("text")]
    public WhatsAppWebhookText? Text { get; set; }
}

public sealed class WhatsAppWebhookText
{
    [JsonPropertyName("body")]
    public string? Body { get; set; }
}
