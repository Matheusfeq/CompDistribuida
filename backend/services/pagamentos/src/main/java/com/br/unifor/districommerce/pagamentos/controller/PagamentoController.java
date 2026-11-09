package com.br.unifor.districommerce.pagamentos.controller;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.br.unifor.districommerce.pagamentos.model.MockConfigRequest;
import com.br.unifor.districommerce.pagamentos.model.Transacao;
import com.br.unifor.districommerce.pagamentos.services.PagamentoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/pagamentos")
@RequiredArgsConstructor
public class PagamentoController {

    private final PagamentoService pagamentoService;

    @GetMapping("/pedido/{pedidoId}")
    public Transacao buscarPorPedido(@PathVariable UUID pedidoId) {
        return pagamentoService.buscarPorPedido(pedidoId);
    }

    @GetMapping("/admin/transacoes")
    public List<Transacao> listarTransacoesAdmin() {
        return pagamentoService.listarTodas();
    }

    @GetMapping("/admin/mock")
    public Map<String, Boolean> consultarMock() {
        return Map.of("aprovar", pagamentoService.isMockAprovar());
    }

    @PostMapping("/admin/mock")
    public Map<String, Boolean> configurarMock(@Valid @RequestBody MockConfigRequest request) {
        pagamentoService.setMockAprovar(request.aprovar());
        return Map.of("aprovar", pagamentoService.isMockAprovar());
    }
}
