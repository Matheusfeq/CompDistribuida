package com.br.unifor.districommerce.pedidos.controller;

import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.pedidos.model.EnvioRequest;
import com.br.unifor.districommerce.pedidos.model.FreteRegiao;
import com.br.unifor.districommerce.pedidos.model.NovoPedidoRequest;
import com.br.unifor.districommerce.pedidos.model.Pedido;
import com.br.unifor.districommerce.pedidos.model.ResumoPedidos;
import com.br.unifor.districommerce.pedidos.services.PedidoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class PedidoController {

    private final PedidoService pedidoService;

    @GetMapping("/pedidos/frete")
    public FreteRegiao calcularFrete(@RequestParam String cep) {
        return pedidoService.calcularFrete(cep);
    }

    @PostMapping("/pedidos")
    public ResponseEntity<Pedido> criar(@AuthenticationPrincipal Jwt jwt,
                                        @Valid @RequestBody NovoPedidoRequest request) {
        UUID usuarioId = UUID.fromString(jwt.getSubject());
        return ResponseEntity.status(HttpStatus.CREATED).body(pedidoService.criar(usuarioId, request));
    }

    @GetMapping("/pedidos")
    public List<Pedido> listarMeusPedidos(@AuthenticationPrincipal Jwt jwt) {
        UUID usuarioId = UUID.fromString(jwt.getSubject());
        return pedidoService.listarDoUsuario(usuarioId);
    }

    @GetMapping("/pedidos/{id}")
    public Pedido buscar(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        UUID usuarioId = UUID.fromString(jwt.getSubject());
        boolean isAdmin = "ADMIN".equals(jwt.getClaimAsString("papel"));
        return pedidoService.buscar(id, usuarioId, isAdmin);
    }

    @GetMapping("/admin/pedidos")
    public Page<Pedido> listarAdmin(@RequestParam(required = false) String status,
                                    @RequestParam(required = false) String busca,
                                    @PageableDefault(size = 20) Pageable pageable) {
        return pedidoService.listarAdmin(status, busca, pageable);
    }

    @GetMapping("/admin/pedidos/resumo")
    public ResumoPedidos resumoAdmin() {
        return pedidoService.resumoAdmin();
    }

    @PostMapping("/admin/pedidos/{id}/envio")
    public Pedido registrarEnvio(@PathVariable UUID id, @Valid @RequestBody EnvioRequest request) {
        return pedidoService.registrarEnvio(id, request.codigoRastreio());
    }

    @PostMapping("/admin/pedidos/{id}/entrega")
    public Pedido registrarEntrega(@PathVariable UUID id) {
        return pedidoService.registrarEntrega(id);
    }
}
