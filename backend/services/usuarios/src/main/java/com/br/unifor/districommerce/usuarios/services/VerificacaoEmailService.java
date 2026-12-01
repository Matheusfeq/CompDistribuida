package com.br.unifor.districommerce.usuarios.services;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.AtualizarPerfilRequest;
import com.br.unifor.districommerce.usuarios.model.CadastroRequest;
import com.br.unifor.districommerce.usuarios.model.RedefinirSenhaRequest;
import com.br.unifor.districommerce.usuarios.model.TokenEmail;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.repositories.TokenEmailRepository;
import com.br.unifor.districommerce.usuarios.repositories.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Confirmação de e-mail e recuperação de senha por link. O token vai só no e-mail;
 * o banco guarda o hash SHA-256, com prazo e uso único.
 */
@Service
@RequiredArgsConstructor
public class VerificacaoEmailService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final UsuarioService usuarioService;
    private final UsuarioRepository usuarioRepository;
    private final TokenEmailRepository tokenRepository;
    private final EmailService emailService;
    private final PasswordEncoder passwordEncoder;

    @Value("${email.confirmacao-horas}")
    private long confirmacaoHoras;
    @Value("${email.recuperacao-minutos}")
    private long recuperacaoMinutos;

    /** Cadastro público: a conta só entra depois de confirmar o e-mail. */
    @Transactional
    public Usuario cadastrar(CadastroRequest req, String papel) {
        Usuario usuario = usuarioService.cadastrar(req, papel);
        usuario.setEmailConfirmado(false);
        usuario = usuarioRepository.save(usuario);
        enviarConfirmacao(usuario);
        return usuario;
    }

    @Transactional
    public void confirmar(String token) {
        TokenEmail t = consumir(token, TokenEmail.CONFIRMACAO, "Link de confirmação inválido ou expirado");
        Usuario usuario = usuarioService.buscar(t.getUsuarioId());
        usuario.setEmailConfirmado(true);
        usuarioRepository.save(usuario);
    }

    /** Troca de e-mail: invalida os links do e-mail antigo e manda a confirmação para o novo. */
    @Transactional
    public Usuario atualizarPerfil(UUID id, AtualizarPerfilRequest req) {
        String emailAnterior = usuarioService.buscar(id).getEmail();
        Usuario usuario = usuarioService.atualizar(id, req);
        if (!usuario.getEmail().equals(emailAnterior)) {
            tokenRepository.invalidarPendentes(id, TokenEmail.RECUPERACAO, Instant.now());
            enviarConfirmacao(usuario); // também invalida as confirmações pendentes
        }
        return usuario;
    }

    /** Não revela se o e-mail existe: quem chama sempre responde 202. */
    @Transactional
    public void reenviarConfirmacao(String email) {
        usuarioRepository.findByEmail(email.trim().toLowerCase())
                .filter(u -> !u.isEmailConfirmado())
                .ifPresent(this::enviarConfirmacao);
    }

    /** Não revela se o e-mail existe: quem chama sempre responde 202. */
    @Transactional
    public void solicitarRecuperacao(String email) {
        usuarioRepository.findByEmail(email.trim().toLowerCase()).ifPresent(u -> {
            String token = novoToken(u.getId(), TokenEmail.RECUPERACAO, Duration.ofMinutes(recuperacaoMinutos));
            emailService.enviarRecuperacao(u.getEmail(), token);
        });
    }

    @Transactional
    public void redefinirSenha(RedefinirSenhaRequest req) {
        TokenEmail t = consumir(req.token(), TokenEmail.RECUPERACAO, "Link de redefinição inválido ou expirado");
        Usuario usuario = usuarioService.buscar(t.getUsuarioId());
        usuario.setSenhaHash(passwordEncoder.encode(req.novaSenha()));
        usuario.setEmailConfirmado(true); // quem abriu o link provou ser dono do e-mail
        usuarioRepository.save(usuario);
        tokenRepository.invalidarPendentes(usuario.getId(), TokenEmail.RECUPERACAO, Instant.now());
    }

    private void enviarConfirmacao(Usuario usuario) {
        String token = novoToken(usuario.getId(), TokenEmail.CONFIRMACAO, Duration.ofHours(confirmacaoHoras));
        emailService.enviarConfirmacao(usuario.getEmail(), token);
    }

    private String novoToken(UUID usuarioId, String tipo, Duration validade) {
        Instant agora = Instant.now();
        tokenRepository.invalidarPendentes(usuarioId, tipo, agora);

        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        TokenEmail t = new TokenEmail();
        t.setId(UUID.randomUUID());
        t.setUsuarioId(usuarioId);
        t.setTipo(tipo);
        t.setTokenHash(hash(token));
        t.setExpiraEm(agora.plus(validade));
        tokenRepository.save(t);
        return token;
    }

    private TokenEmail consumir(String token, String tipo, String erro) {
        return tokenRepository.findByTokenHashAndTipo(hash(token), tipo)
                .filter(t -> tokenRepository.consumir(t.getId(), Instant.now()) == 1)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, erro));
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e); // SHA-256 é obrigatório em toda JVM
        }
    }
}
