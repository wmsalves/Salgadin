using Salgadin.DTOs;

namespace Salgadin.Services
{
    public interface IAuthService
    {
        Task<string> RegisterAsync(UserRegisterDto dto);
        Task<string> LoginAsync(UserLoginDto dto);
        Task<string> LoginWithGoogleAsync(GoogleLoginRequest dto, CancellationToken cancellationToken = default);
        Task<string> ForgotPasswordAsync(ForgotPasswordRequestDto dto, CancellationToken cancellationToken = default);
        /// <summary>Diz se o link de recuperacao ainda pode ser usado (sem consumi-lo).</summary>
        Task<bool> IsResetTokenValidAsync(string token, CancellationToken cancellationToken = default);
        /// <summary>Redefine a senha e devolve o email da conta (para preencher o login).</summary>
        Task<string> ResetPasswordAsync(ResetPasswordRequestDto dto, CancellationToken cancellationToken = default);
        Task<UserProfileDto> GetProfileAsync();
        Task<(string Token, UserProfileDto Profile)> UpdateProfileAsync(UpdateUserProfileDto dto);
    }
}
