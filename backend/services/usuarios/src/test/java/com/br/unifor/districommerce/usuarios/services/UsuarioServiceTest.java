package com.br.unifor.districommerce.usuarios.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.AtualizarPerfilRequest;
import com.br.unifor.districommerce.usuarios.model.CadastroRequest;
import com.br.unifor.districommerce.usuarios.model.LoginRequest;
import com.br.unifor.districommerce.usuarios.model.TokenResponse;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.repositories.UsuarioRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class UsuarioServiceTest {

    @Mock
    private UsuarioRepository repository;
    @Mock
    private TokenService tokenService;

    // BCrypt real (custo baixo só para o teste ficar rápido): confere que a senha nunca é gravada em texto
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);
    private UsuarioService service;

    @BeforeEach
    void setUp() {
        service = new UsuarioService(repository, passwordEncoder, tokenService);
    }

    // ---------- Cadastro ----------

    @Test
    void cadastroNormalizaEmailEGravaSenhaComBcrypt() {
        when(repository.existsByEmail("ana@exemplo.com")).thenReturn(false);
        when(repository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

        Usuario usuario = service.cadastrar(new CadastroRequest(" Ana ", " Ana@Exemplo.COM ", "senha12345"), "CLIENTE");

        assertThat(usuario.getEmail()).isEqualTo("ana@exemplo.com");
        assertThat(usuario.getNome()).isEqualTo("Ana");
        assertThat(usuario.getPapel()).isEqualTo("CLIENTE");
        assertThat(usuario.getSenhaHash()).isNotEqualTo("senha12345").startsWith("$2");
        assertThat(passwordEncoder.matches("senha12345", usuario.getSenhaHash())).isTrue();
    }

    @Test
    void cadastroRejeitaEmailJaExistenteIgnorandoMaiusculas() {
        when(repository.existsByEmail("ana@exemplo.com")).thenReturn(true);

        assertThatThrownBy(() -> service.cadastrar(new CadastroRequest("Ana", "ANA@exemplo.com", "senha12345"), "CLIENTE"))
                .satisfies(e -> assertStatus(e, HttpStatus.CONFLICT));
        verify(repository, never()).save(any());
    }

    // ---------- Login ----------

    @Test
    void loginComCredenciaisValidasGeraToken() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        TokenResponse token = new TokenResponse("jwt", 120);
        when(repository.findByEmail("ana@exemplo.com")).thenReturn(Optional.of(usuario));
        when(tokenService.gerar(usuario)).thenReturn(token);

        assertThat(service.login(new LoginRequest("Ana@Exemplo.com", "senha12345"))).isSameAs(token);
    }

    @Test
    void loginComSenhaErradaRetorna401SemGerarToken() {
        when(repository.findByEmail("ana@exemplo.com")).thenReturn(Optional.of(usuario("ana@exemplo.com", "senha12345")));

        assertThatThrownBy(() -> service.login(new LoginRequest("ana@exemplo.com", "errada123")))
                .satisfies(e -> assertStatus(e, HttpStatus.UNAUTHORIZED));
        verifyNoInteractions(tokenService);
    }

    @Test
    void loginComEmailInexistenteRetornaMesmoErroDeSenhaErrada() {
        when(repository.findByEmail("nao@existe.com")).thenReturn(Optional.empty());

        // mesma resposta para e-mail e senha: não revela quais e-mails estão cadastrados
        assertThatThrownBy(() -> service.login(new LoginRequest("nao@existe.com", "qualquer1")))
                .satisfies(e -> assertStatus(e, HttpStatus.UNAUTHORIZED))
                .hasMessageContaining("E-mail ou senha inválidos");
    }

    @Test
    void loginDeContaSemEmailConfirmadoRetorna403SemGerarToken() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        usuario.setEmailConfirmado(false);
        when(repository.findByEmail("ana@exemplo.com")).thenReturn(Optional.of(usuario));

        assertThatThrownBy(() -> service.login(new LoginRequest("ana@exemplo.com", "senha12345")))
                .satisfies(e -> assertStatus(e, HttpStatus.FORBIDDEN));
        verifyNoInteractions(tokenService);
    }

    @Test
    void cadastroDiretoNasceSemEmailConfirmado() {
        when(repository.existsByEmail("ana@exemplo.com")).thenReturn(false);
        when(repository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

        // padrão seguro: quem chamar cadastrar sem passar pela confirmação não ganha conta confirmada
        assertThat(service.cadastrar(new CadastroRequest("Ana", "ana@exemplo.com", "senha12345"), "CLIENTE").isEmailConfirmado()).isFalse();
    }

    @Test
    void cadastroDeFornecedorGravaPapelFornecedor() {
        when(repository.existsByEmail("forn@exemplo.com")).thenReturn(false);
        when(repository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

        Usuario usuario = service.cadastrar(new CadastroRequest("Forn", "forn@exemplo.com", "senha12345"), "FORNECEDOR");

        assertThat(usuario.getPapel()).isEqualTo("FORNECEDOR");
    }

    // ---------- Perfil ----------

    @Test
    void atualizacaoRejeitaEmailDeOutroUsuario() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        when(repository.findById(usuario.getId())).thenReturn(Optional.of(usuario));
        when(repository.existsByEmail("bia@exemplo.com")).thenReturn(true);

        assertThatThrownBy(() -> service.atualizar(usuario.getId(), new AtualizarPerfilRequest("Ana", "bia@exemplo.com", null, "senha12345")))
                .satisfies(e -> assertStatus(e, HttpStatus.CONFLICT));
        verify(repository, never()).save(any());
    }

    @Test
    void atualizacaoSemNovaSenhaMantemSenhaAtual() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        String hashAnterior = usuario.getSenhaHash();
        when(repository.findById(usuario.getId())).thenReturn(Optional.of(usuario));
        when(repository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

        Usuario atualizado = service.atualizar(usuario.getId(), new AtualizarPerfilRequest("Ana Maria", "ana@exemplo.com", "  ", null));

        assertThat(atualizado.getNome()).isEqualTo("Ana Maria");
        assertThat(atualizado.getSenhaHash()).isEqualTo(hashAnterior);
    }

    @Test
    void atualizacaoComNovaSenhaTrocaHash() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        when(repository.findById(usuario.getId())).thenReturn(Optional.of(usuario));
        when(repository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

        Usuario atualizado = service.atualizar(usuario.getId(), new AtualizarPerfilRequest("Ana", "ana@exemplo.com", "novaSenha99", "senha12345"));

        assertThat(passwordEncoder.matches("novaSenha99", atualizado.getSenhaHash())).isTrue();
    }

    @Test
    void trocaDeEmailOuSenhaSemSenhaAtualCorretaRetorna400SemAlterarNada() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        String hashAnterior = usuario.getSenhaHash();
        when(repository.findById(usuario.getId())).thenReturn(Optional.of(usuario));

        // cenário da revisão: com um JWT roubado, trocar o e-mail pelo do atacante e pedir a recuperação de senha
        assertThatThrownBy(() -> service.atualizar(usuario.getId(), new AtualizarPerfilRequest("Ana", "atacante@exemplo.com", null, null)))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
        assertThatThrownBy(() -> service.atualizar(usuario.getId(), new AtualizarPerfilRequest("Ana", "atacante@exemplo.com", null, "errada123")))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));
        assertThatThrownBy(() -> service.atualizar(usuario.getId(), new AtualizarPerfilRequest("Ana", "ana@exemplo.com", "tomada123", null)))
                .satisfies(e -> assertStatus(e, HttpStatus.BAD_REQUEST));

        assertThat(usuario.getEmail()).isEqualTo("ana@exemplo.com");
        assertThat(usuario.getSenhaHash()).isEqualTo(hashAnterior);
        verify(repository, never()).save(any());
    }

    @Test
    void trocaDeEmailComSenhaAtualDeixaNovoEmailPendenteDeConfirmacao() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        when(repository.findById(usuario.getId())).thenReturn(Optional.of(usuario));
        when(repository.existsByEmail("nova@exemplo.com")).thenReturn(false);
        when(repository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

        Usuario atualizado = service.atualizar(usuario.getId(), new AtualizarPerfilRequest("Ana", "Nova@Exemplo.com", null, "senha12345"));

        assertThat(atualizado.getEmail()).isEqualTo("nova@exemplo.com");
        assertThat(atualizado.isEmailConfirmado()).isFalse();
    }

    @Test
    void trocaSoDoNomeNaoExigeSenhaAtualNemDesconfirmaEmail() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        when(repository.findById(usuario.getId())).thenReturn(Optional.of(usuario));
        when(repository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));

        Usuario atualizado = service.atualizar(usuario.getId(), new AtualizarPerfilRequest("Ana Maria", " ANA@exemplo.com ", null, null));

        assertThat(atualizado.getNome()).isEqualTo("Ana Maria");
        assertThat(atualizado.isEmailConfirmado()).isTrue();
    }

    @Test
    void contaAnonimizadaNaoEEncontradaNemComJwtValido() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        usuario.setAnonimizadoEm(Instant.now());
        when(repository.findById(usuario.getId())).thenReturn(Optional.of(usuario));

        assertThatThrownBy(() -> service.buscar(usuario.getId()))
                .satisfies(e -> assertStatus(e, HttpStatus.NOT_FOUND));
        // atualizar passa por buscar: a exclusão não pode ser revertida pelo PUT /usuarios/me
        assertThatThrownBy(() -> service.atualizar(usuario.getId(), new AtualizarPerfilRequest("Ana", "ana@exemplo.com", null, null)))
                .satisfies(e -> assertStatus(e, HttpStatus.NOT_FOUND));
        verify(repository, never()).save(any());
    }

    @Test
    void loginDeContaAnonimizadaRetorna401MesmoComSenhaCerta() {
        Usuario usuario = usuario("ana@exemplo.com", "senha12345");
        usuario.setAnonimizadoEm(Instant.now());
        when(repository.findByEmail("ana@exemplo.com")).thenReturn(Optional.of(usuario));

        assertThatThrownBy(() -> service.login(new LoginRequest("ana@exemplo.com", "senha12345")))
                .satisfies(e -> assertStatus(e, HttpStatus.UNAUTHORIZED));
        verifyNoInteractions(tokenService);
    }

    @Test
    void buscaDeUsuarioInexistenteRetorna404() {
        UUID id = UUID.randomUUID();
        when(repository.findById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.buscar(id))
                .satisfies(e -> assertStatus(e, HttpStatus.NOT_FOUND));
    }

    // ---------- Apoio ----------

    private Usuario usuario(String email, String senha) {
        Usuario u = new Usuario();
        u.setId(UUID.randomUUID());
        u.setNome("Ana");
        u.setEmail(email);
        u.setSenhaHash(passwordEncoder.encode(senha));
        u.setPapel("CLIENTE");
        u.setEmailConfirmado(true);
        return u;
    }

    private static void assertStatus(Throwable erro, HttpStatusCode esperado) {
        assertThat(erro).isInstanceOf(ResponseStatusException.class);
        assertThat(((ResponseStatusException) erro).getStatusCode()).isEqualTo(esperado);
    }
}
