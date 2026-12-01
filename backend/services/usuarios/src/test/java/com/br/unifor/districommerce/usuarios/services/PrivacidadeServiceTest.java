package com.br.unifor.districommerce.usuarios.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.Endereco;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.repositories.EnderecoRepository;
import com.br.unifor.districommerce.usuarios.repositories.TokenEmailRepository;
import com.br.unifor.districommerce.usuarios.repositories.UsuarioRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class PrivacidadeServiceTest {

    @Mock
    private UsuarioService usuarioService;
    @Mock
    private UsuarioRepository usuarioRepository;
    @Mock
    private EnderecoRepository enderecoRepository;
    @Mock
    private TokenEmailRepository tokenRepository;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);
    private PrivacidadeService service;
    private Usuario usuario;

    @BeforeEach
    void setUp() {
        service = new PrivacidadeService(usuarioService, usuarioRepository, enderecoRepository, tokenRepository, passwordEncoder);
        usuario = new Usuario();
        usuario.setId(UUID.randomUUID());
        usuario.setNome("Ana Souza");
        usuario.setEmail("ana@exemplo.com");
        usuario.setSenhaHash(passwordEncoder.encode("senha12345"));
        usuario.setPapel("CLIENTE");
        when(usuarioService.buscar(usuario.getId())).thenReturn(usuario);
    }

    @Test
    void exportacaoTrazPerfilEEnderecos() {
        Endereco endereco = new Endereco();
        when(enderecoRepository.findByUsuarioId(usuario.getId())).thenReturn(List.of(endereco));

        var dados = service.exportar(usuario.getId());

        assertThat(dados.usuario()).isSameAs(usuario);
        assertThat(dados.enderecos()).containsExactly(endereco);
    }

    @Test
    void anonimizacaoRemoveNomeEmailSenhaEEnderecos() {
        List<Endereco> enderecos = List.of(new Endereco());
        when(enderecoRepository.findByUsuarioId(usuario.getId())).thenReturn(enderecos);

        service.anonimizar(usuario.getId(), "senha12345");

        assertThat(usuario.getNome()).doesNotContain("Ana");
        assertThat(usuario.getEmail()).doesNotContain("ana").endsWith(".invalid");
        assertThat(passwordEncoder.matches("senha12345", usuario.getSenhaHash())).isFalse();
        assertThat(usuario.getAnonimizadoEm()).isNotNull(); // marca que faz o serviço recusar o JWT antigo
        verify(usuarioRepository).save(usuario);
        verify(enderecoRepository).deleteAll(enderecos);
        verify(tokenRepository).apagarDoUsuario(usuario.getId());
    }

    @Test
    void anonimizacaoComSenhaErradaRetorna400SemAlterarNada() {
        assertThatThrownBy(() -> service.anonimizar(usuario.getId(), "errada123"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        assertThat(usuario.getEmail()).isEqualTo("ana@exemplo.com");
        verify(usuarioRepository, never()).save(any());
    }
}
