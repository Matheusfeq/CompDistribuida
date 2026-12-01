package com.br.unifor.districommerce.usuarios.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.AtualizarPerfilRequest;
import com.br.unifor.districommerce.usuarios.model.CadastroRequest;
import com.br.unifor.districommerce.usuarios.model.RedefinirSenhaRequest;
import com.br.unifor.districommerce.usuarios.model.TokenEmail;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.repositories.TokenEmailRepository;
import com.br.unifor.districommerce.usuarios.repositories.UsuarioRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class VerificacaoEmailServiceTest {

    @Mock
    private UsuarioService usuarioService;
    @Mock
    private UsuarioRepository usuarioRepository;
    @Mock
    private TokenEmailRepository tokenRepository;
    @Mock
    private EmailService emailService;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);
    private VerificacaoEmailService service;

    @BeforeEach
    void setUp() {
        service = new VerificacaoEmailService(usuarioService, usuarioRepository, tokenRepository, emailService, passwordEncoder);
        ReflectionTestUtils.setField(service, "confirmacaoHoras", 24L);
        ReflectionTestUtils.setField(service, "recuperacaoMinutos", 30L);
    }

    // ---------- Cadastro e confirmação ----------

    @Test
    void cadastroPublicoDeixaContaPendenteEEnviaLinkComTokenQueNaoFicaNoBanco() {
        Usuario usuario = usuario();
        CadastroRequest req = new CadastroRequest("Ana", "ana@exemplo.com", "senha12345");
        when(usuarioService.cadastrar(req, "FORNECEDOR")).thenReturn(usuario);
        when(usuarioRepository.save(usuario)).thenReturn(usuario);

        Usuario criado = service.cadastrar(req, "FORNECEDOR");

        assertThat(criado.isEmailConfirmado()).isFalse();
        ArgumentCaptor<String> tokenEnviado = ArgumentCaptor.forClass(String.class);
        verify(emailService).enviarConfirmacao(eq("ana@exemplo.com"), tokenEnviado.capture());
        ArgumentCaptor<TokenEmail> salvo = ArgumentCaptor.forClass(TokenEmail.class);
        verify(tokenRepository).save(salvo.capture());

        assertThat(tokenEnviado.getValue()).hasSizeGreaterThanOrEqualTo(43); // 32 bytes em base64url
        assertThat(salvo.getValue().getTokenHash())
                .isEqualTo(VerificacaoEmailService.hash(tokenEnviado.getValue()))
                .isNotEqualTo(tokenEnviado.getValue());
        assertThat(salvo.getValue().getTipo()).isEqualTo(TokenEmail.CONFIRMACAO);
        assertThat(salvo.getValue().getExpiraEm()).isAfter(Instant.now().plusSeconds(23 * 3600));
    }

    @Test
    void confirmacaoComTokenValidoConfirmaEmail() {
        Usuario usuario = usuario();
        usuario.setEmailConfirmado(false);
        TokenEmail t = token(usuario.getId(), TokenEmail.CONFIRMACAO);
        when(tokenRepository.findByTokenHashAndTipo(VerificacaoEmailService.hash("abc"), TokenEmail.CONFIRMACAO))
                .thenReturn(Optional.of(t));
        when(tokenRepository.consumir(eq(t.getId()), any())).thenReturn(1);
        when(usuarioService.buscar(usuario.getId())).thenReturn(usuario);

        service.confirmar("abc");

        assertThat(usuario.isEmailConfirmado()).isTrue();
    }

    @Test
    void confirmacaoComTokenJaUsadoOuExpiradoRetorna400() {
        TokenEmail t = token(UUID.randomUUID(), TokenEmail.CONFIRMACAO);
        when(tokenRepository.findByTokenHashAndTipo(anyString(), eq(TokenEmail.CONFIRMACAO))).thenReturn(Optional.of(t));
        when(tokenRepository.consumir(eq(t.getId()), any())).thenReturn(0); // já usado ou vencido

        assertThatThrownBy(() -> service.confirmar("abc")).satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
        verifyNoInteractions(usuarioService);
    }

    @Test
    void confirmacaoComTokenInexistenteRetorna400() {
        when(tokenRepository.findByTokenHashAndTipo(anyString(), eq(TokenEmail.CONFIRMACAO))).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.confirmar("inventado")).satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
    }

    @Test
    void reenvioIgnoraContaJaConfirmada() {
        when(usuarioRepository.findByEmail("ana@exemplo.com")).thenReturn(Optional.of(usuario()));

        service.reenviarConfirmacao(" Ana@Exemplo.com ");

        verifyNoInteractions(emailService);
    }

    // ---------- Troca de e-mail no perfil ----------

    @Test
    void trocaDeEmailInvalidaLinksDoEmailAntigoEEnviaConfirmacaoParaONovo() {
        Usuario usuario = usuario();
        AtualizarPerfilRequest req = new AtualizarPerfilRequest("Ana", "nova@exemplo.com", null, "senha12345");
        when(usuarioService.buscar(usuario.getId())).thenReturn(usuario);
        when(usuarioService.atualizar(usuario.getId(), req)).thenAnswer(inv -> {
            usuario.setEmail("nova@exemplo.com");
            usuario.setEmailConfirmado(false);
            return usuario;
        });

        service.atualizarPerfil(usuario.getId(), req);

        verify(tokenRepository).invalidarPendentes(eq(usuario.getId()), eq(TokenEmail.RECUPERACAO), any());
        verify(tokenRepository).invalidarPendentes(eq(usuario.getId()), eq(TokenEmail.CONFIRMACAO), any());
        verify(emailService).enviarConfirmacao(eq("nova@exemplo.com"), anyString());
    }

    @Test
    void atualizacaoSemTrocaDeEmailNaoEnviaNada() {
        Usuario usuario = usuario();
        AtualizarPerfilRequest req = new AtualizarPerfilRequest("Ana Maria", "ana@exemplo.com", null, null);
        when(usuarioService.buscar(usuario.getId())).thenReturn(usuario);
        when(usuarioService.atualizar(usuario.getId(), req)).thenReturn(usuario);

        service.atualizarPerfil(usuario.getId(), req);

        verifyNoInteractions(emailService, tokenRepository);
    }

    // ---------- Recuperação de senha ----------

    @Test
    void recuperacaoComEmailInexistenteNaoEnviaNada() {
        when(usuarioRepository.findByEmail("nao@existe.com")).thenReturn(Optional.empty());

        service.solicitarRecuperacao("nao@existe.com");

        verifyNoInteractions(emailService);
        verify(tokenRepository, never()).save(any());
    }

    @Test
    void recuperacaoEnviaLinkQueExpiraEm30Minutos() {
        Usuario usuario = usuario();
        when(usuarioRepository.findByEmail("ana@exemplo.com")).thenReturn(Optional.of(usuario));

        service.solicitarRecuperacao("ana@exemplo.com");

        ArgumentCaptor<TokenEmail> salvo = ArgumentCaptor.forClass(TokenEmail.class);
        verify(tokenRepository).save(salvo.capture());
        assertThat(salvo.getValue().getTipo()).isEqualTo(TokenEmail.RECUPERACAO);
        assertThat(salvo.getValue().getExpiraEm()).isBefore(Instant.now().plusSeconds(31 * 60));
        verify(tokenRepository).invalidarPendentes(eq(usuario.getId()), eq(TokenEmail.RECUPERACAO), any());
        verify(emailService).enviarRecuperacao(eq("ana@exemplo.com"), anyString());
    }

    @Test
    void redefinicaoTrocaSenhaComBcryptEInvalidaOutrosLinks() {
        Usuario usuario = usuario();
        usuario.setEmailConfirmado(false); // conta ainda pendente: o link de redefinição prova o e-mail
        TokenEmail t = token(usuario.getId(), TokenEmail.RECUPERACAO);
        when(tokenRepository.findByTokenHashAndTipo(VerificacaoEmailService.hash("xyz"), TokenEmail.RECUPERACAO))
                .thenReturn(Optional.of(t));
        when(tokenRepository.consumir(eq(t.getId()), any())).thenReturn(1);
        when(usuarioService.buscar(usuario.getId())).thenReturn(usuario);

        service.redefinirSenha(new RedefinirSenhaRequest("xyz", "novaSenha99"));

        assertThat(passwordEncoder.matches("novaSenha99", usuario.getSenhaHash())).isTrue();
        assertThat(usuario.isEmailConfirmado()).isTrue();
        verify(tokenRepository).invalidarPendentes(eq(usuario.getId()), eq(TokenEmail.RECUPERACAO), any());
    }

    @Test
    void tokenDeConfirmacaoNaoServeParaRedefinirSenha() {
        when(tokenRepository.findByTokenHashAndTipo(anyString(), eq(TokenEmail.RECUPERACAO))).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.redefinirSenha(new RedefinirSenhaRequest("tokenDeConfirmacao", "novaSenha99")))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
    }

    // ---------- Apoio ----------

    private Usuario usuario() {
        Usuario u = new Usuario();
        u.setId(UUID.randomUUID());
        u.setNome("Ana");
        u.setEmail("ana@exemplo.com");
        u.setSenhaHash(passwordEncoder.encode("senha12345"));
        u.setPapel("CLIENTE");
        u.setEmailConfirmado(true);
        return u;
    }

    private static TokenEmail token(UUID usuarioId, String tipo) {
        TokenEmail t = new TokenEmail();
        t.setId(UUID.randomUUID());
        t.setUsuarioId(usuarioId);
        t.setTipo(tipo);
        return t;
    }

    private static void assertStatus(Throwable erro, HttpStatus esperado) {
        assertThat(erro).isInstanceOf(ResponseStatusException.class);
        assertThat(((ResponseStatusException) erro).getStatusCode()).isEqualTo(esperado);
    }
}
