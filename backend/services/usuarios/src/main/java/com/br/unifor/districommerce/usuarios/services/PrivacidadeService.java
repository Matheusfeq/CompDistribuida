package com.br.unifor.districommerce.usuarios.services;

import java.time.Instant;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.DadosPessoais;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.repositories.EnderecoRepository;
import com.br.unifor.districommerce.usuarios.repositories.TokenEmailRepository;
import com.br.unifor.districommerce.usuarios.repositories.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Acesso e anonimização dos dados pessoais guardados no serviço de Usuários (LGPD).
 * Pedidos ficam no serviço de Pedidos e não são alterados aqui.
 */
@Service
@RequiredArgsConstructor
public class PrivacidadeService {

    private final UsuarioService usuarioService;
    private final UsuarioRepository usuarioRepository;
    private final EnderecoRepository enderecoRepository;
    private final TokenEmailRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;

    public DadosPessoais exportar(UUID usuarioId) {
        return new DadosPessoais(usuarioService.buscar(usuarioId), enderecoRepository.findByUsuarioId(usuarioId));
    }

    /** Mantém o registro (o id segue referenciado pelos pedidos), mas sem dado que identifique a pessoa. */
    @Transactional
    public void anonimizar(UUID usuarioId, String senha) {
        Usuario usuario = usuarioService.buscar(usuarioId);
        if (!passwordEncoder.matches(senha, usuario.getSenhaHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Senha incorreta");
        }
        usuario.setNome("Usuário removido");
        usuario.setEmail("removido-" + usuarioId + "@anonimizado.invalid");
        // senha aleatória que ninguém conhece: a conta não entra mais
        usuario.setSenhaHash(passwordEncoder.encode(UUID.randomUUID().toString()));
        usuario.setAnonimizadoEm(Instant.now());
        usuarioRepository.save(usuario);
        enderecoRepository.deleteAll(enderecoRepository.findByUsuarioId(usuarioId));
        tokenRepository.apagarDoUsuario(usuarioId);
    }
}
