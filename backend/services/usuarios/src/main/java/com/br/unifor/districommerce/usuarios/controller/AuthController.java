package com.br.unifor.districommerce.usuarios.controller;

import com.br.unifor.districommerce.usuarios.model.CadastroRequest;
import com.br.unifor.districommerce.usuarios.model.LoginRequest;
import com.br.unifor.districommerce.usuarios.model.TokenResponse;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.services.UsuarioService;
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

    @PostMapping("/cadastro")
    public ResponseEntity<Usuario> cadastrar(@Valid @RequestBody CadastroRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(usuarioService.cadastrar(req, "CLIENTE"));
    }

    @PostMapping("/cadastro/fornecedor")
    public ResponseEntity<Usuario> cadastrarFornecedor(@Valid @RequestBody CadastroRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(usuarioService.cadastrar(req, "FORNECEDOR"));
    }

    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest req) {
        return usuarioService.login(req);
    }
}
