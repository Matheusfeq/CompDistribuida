package com.br.unifor.districommerce.usuarios.services;

import java.time.Instant;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.AtualizarPerfilRequest;
import com.br.unifor.districommerce.usuarios.model.CadastroRequest;
import com.br.unifor.districommerce.usuarios.model.LoginRequest;
import com.br.unifor.districommerce.usuarios.model.TokenResponse;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.repositories.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class UsuarioService {

    private final UsuarioRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final TokenService tokenService;

    public Usuario cadastrar(CadastroRequest req, String papel) {
        String email = req.email().trim().toLowerCase();
        if (repository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "E-mail já cadastrado");
        }
        Usuario usuario = new Usuario();
        usuario.setId(UUID.randomUUID());
        usuario.setNome(req.nome().trim());
        usuario.setEmail(email);
        usuario.setSenhaHash(passwordEncoder.encode(req.senha()));
        usuario.setPapel(papel);
        usuario.setCriadoEm(Instant.now());
        return repository.save(usuario);
    }

    public TokenResponse login(LoginRequest req) {
        Usuario usuario = repository.findByEmail(req.email().trim().toLowerCase())
                .filter(u -> u.getAnonimizadoEm() == null)
                .filter(u -> passwordEncoder.matches(req.senha(), u.getSenhaHash()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "E-mail ou senha inválidos"));
        // checado só depois da senha: não revela a terceiros quais contas estão pendentes
        if (!usuario.isEmailConfirmado()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.");
        }
        return tokenService.gerar(usuario);
    }

    public Usuario buscar(UUID id) {
        return repository.findById(id)
                .filter(u -> u.getAnonimizadoEm() == null) // conta excluída não volta, nem com JWT ainda válido
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuário não encontrado"));
    }

    public Usuario atualizar(UUID id, AtualizarPerfilRequest req) {
        Usuario usuario = buscar(id);
        String novoEmail = req.email().trim().toLowerCase();
        boolean trocaEmail = !novoEmail.equalsIgnoreCase(usuario.getEmail());
        boolean trocaSenha = req.novaSenha() != null && !req.novaSenha().isBlank();
        // JWT roubado não basta para trocar e-mail ou senha (e redirecionar a recuperação de senha)
        if ((trocaEmail || trocaSenha)
                && (req.senhaAtual() == null || !passwordEncoder.matches(req.senhaAtual(), usuario.getSenhaHash()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe a senha atual correta para alterar e-mail ou senha");
        }
        if (trocaEmail && repository.existsByEmail(novoEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "E-mail já cadastrado por outro usuário");
        }
        usuario.setNome(req.nome().trim());
        usuario.setEmail(novoEmail);
        if (trocaEmail) {
            usuario.setEmailConfirmado(false); // o e-mail novo só vale depois de confirmado
        }
        if (trocaSenha) {
            usuario.setSenhaHash(passwordEncoder.encode(req.novaSenha()));
        }
        return repository.save(usuario);
    }
}
