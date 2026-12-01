package com.br.unifor.districommerce.usuarios.controller;

import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.usuarios.model.AtualizarPerfilRequest;
import com.br.unifor.districommerce.usuarios.model.DadosPessoais;
import com.br.unifor.districommerce.usuarios.model.Endereco;
import com.br.unifor.districommerce.usuarios.model.ExclusaoContaRequest;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.services.EnderecoService;
import com.br.unifor.districommerce.usuarios.services.PrivacidadeService;
import com.br.unifor.districommerce.usuarios.services.UsuarioService;
import com.br.unifor.districommerce.usuarios.services.VerificacaoEmailService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Rotas do usuário logado. O id vem do "sub" do token, nunca da URL. */
@RestController
@RequestMapping("/usuarios/me")
@RequiredArgsConstructor
public class UsuarioController {

    private final UsuarioService usuarioService;
    private final EnderecoService enderecoService;
    private final PrivacidadeService privacidadeService;
    private final VerificacaoEmailService verificacaoEmailService;

    @GetMapping
    public Usuario perfil(@AuthenticationPrincipal Jwt jwt) {
        return usuarioService.buscar(idDo(jwt));
    }

    @PutMapping
    public Usuario atualizarPerfil(@AuthenticationPrincipal Jwt jwt,
                                   @Valid @RequestBody AtualizarPerfilRequest request) {
        return verificacaoEmailService.atualizarPerfil(idDo(jwt), request);
    }

    @DeleteMapping
    public ResponseEntity<Void> excluirConta(@AuthenticationPrincipal Jwt jwt,
                                             @Valid @RequestBody ExclusaoContaRequest request) {
        privacidadeService.anonimizar(idDo(jwt), request.senha());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/dados")
    public DadosPessoais exportarDados(@AuthenticationPrincipal Jwt jwt) {
        return privacidadeService.exportar(idDo(jwt));
    }

    @GetMapping("/enderecos")
    public List<Endereco> listarEnderecos(@AuthenticationPrincipal Jwt jwt) {
        return enderecoService.listar(idDo(jwt));
    }

    @PostMapping("/enderecos")
    public ResponseEntity<Endereco> adicionarEndereco(@AuthenticationPrincipal Jwt jwt,
                                                      @Valid @RequestBody Endereco endereco) {
        return ResponseEntity.status(HttpStatus.CREATED).body(enderecoService.adicionar(idDo(jwt), endereco));
    }

    @PutMapping("/enderecos/{id}")
    public Endereco atualizarEndereco(@AuthenticationPrincipal Jwt jwt,
                                      @PathVariable UUID id,
                                      @Valid @RequestBody Endereco endereco) {
        return enderecoService.atualizar(idDo(jwt), id, endereco);
    }

    @DeleteMapping("/enderecos/{id}")
    public ResponseEntity<Void> removerEndereco(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        enderecoService.remover(idDo(jwt), id);
        return ResponseEntity.noContent().build();
    }

    // Passa por buscar: conta anonimizada responde 404 em todas as rotas, inclusive endereços
    private UUID idDo(Jwt jwt) {
        return usuarioService.buscar(UUID.fromString(jwt.getSubject())).getId();
    }
}
