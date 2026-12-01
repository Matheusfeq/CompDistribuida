package com.br.unifor.districommerce.usuarios.controller;

import com.br.unifor.districommerce.usuarios.model.CadastroRequest;
import com.br.unifor.districommerce.usuarios.model.EmailRequest;
import com.br.unifor.districommerce.usuarios.model.LoginRequest;
import com.br.unifor.districommerce.usuarios.model.RedefinirSenhaRequest;
import com.br.unifor.districommerce.usuarios.model.TokenRequest;
import com.br.unifor.districommerce.usuarios.model.TokenResponse;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.services.UsuarioService;
import com.br.unifor.districommerce.usuarios.services.VerificacaoEmailService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class AuthController {

    private final UsuarioService usuarioService;
    private final VerificacaoEmailService verificacaoEmailService;

    @PostMapping("/cadastro")
    public ResponseEntity<Usuario> cadastrar(@Valid @RequestBody CadastroRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(verificacaoEmailService.cadastrar(req, "CLIENTE"));
    }

    @PostMapping("/cadastro/fornecedor")
    public ResponseEntity<Usuario> cadastrarFornecedor(@Valid @RequestBody CadastroRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(verificacaoEmailService.cadastrar(req, "FORNECEDOR"));
    }

    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest req) {
        return usuarioService.login(req);
    }

    @PostMapping("/confirmar-email")
    public ResponseEntity<Void> confirmarEmail(@Valid @RequestBody TokenRequest req) {
        verificacaoEmailService.confirmar(req.token());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reenviar-confirmacao")
    public ResponseEntity<Void> reenviarConfirmacao(@Valid @RequestBody EmailRequest req) {
        verificacaoEmailService.reenviarConfirmacao(req.email());
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/recuperar-senha")
    public ResponseEntity<Void> recuperarSenha(@Valid @RequestBody EmailRequest req) {
        verificacaoEmailService.solicitarRecuperacao(req.email());
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/redefinir-senha")
    public ResponseEntity<Void> redefinirSenha(@Valid @RequestBody RedefinirSenhaRequest req) {
        verificacaoEmailService.redefinirSenha(req);
        return ResponseEntity.noContent().build();
    }
}
