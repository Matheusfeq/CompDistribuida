package com.br.unifor.districommerce.pagamentos.controller;

import java.util.UUID;

import com.br.unifor.districommerce.pagamentos.model.ConfigGatewayRequest;
import com.br.unifor.districommerce.pagamentos.model.EstadoGateway;
import com.br.unifor.districommerce.pagamentos.model.Transacao;
import com.br.unifor.districommerce.pagamentos.services.PagamentoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/pagamentos")
@RequiredArgsConstructor
public class PagamentoController {

    private final PagamentoService pagamentoService;

    // Só ADMIN (regra /pagamentos/admin/** no SecurityConfig e no API Gateway): a transação não guarda
    // o dono do pedido, então não há como restringir ao cliente dono.
    @GetMapping("/admin/pedido/{pedidoId}")
    public Transacao buscarPorPedido(@PathVariable UUID pedidoId) {
        return pagamentoService.buscarPorPedido(pedidoId);
    }

    @GetMapping("/admin/transacoes")
    public Page<Transacao> listarTransacoesAdmin(
            @RequestParam(required = false) String status,
            @PageableDefault(size = 20, sort = "criadoEm", direction = Sort.Direction.DESC) Pageable pageable) {
        return pagamentoService.listar(status, pageable);
    }

    // Modo do gateway simulado + estado do circuito Pagamentos -> Gateway
    @GetMapping("/admin/mock")
    public EstadoGateway consultarGateway() {
        return pagamentoService.consultarGateway();
    }

    @PostMapping("/admin/mock")
    public EstadoGateway configurarGateway(@Valid @RequestBody ConfigGatewayRequest request) {
        return pagamentoService.configurarGateway(request.modo());
    }
}
