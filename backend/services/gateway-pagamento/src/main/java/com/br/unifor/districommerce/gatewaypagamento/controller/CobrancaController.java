package com.br.unifor.districommerce.gatewaypagamento.controller;

import com.br.unifor.districommerce.gatewaypagamento.model.Cobranca;
import com.br.unifor.districommerce.gatewaypagamento.model.CobrancaRequest;
import com.br.unifor.districommerce.gatewaypagamento.model.ConfigGateway;
import com.br.unifor.districommerce.gatewaypagamento.services.CobrancaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class CobrancaController {

    private final CobrancaService cobrancaService;

    // Idempotency-Key = pedido_id: repetir a chamada (retry) nunca cobra duas vezes
    @PostMapping("/cobrancas")
    public Cobranca cobrar(@RequestHeader("Idempotency-Key") String idempotencyKey,
                           @Valid @RequestBody CobrancaRequest request) {
        return cobrancaService.cobrar(idempotencyKey, request);
    }

    @GetMapping("/config")
    public ConfigGateway consultarConfig() {
        return new ConfigGateway(cobrancaService.getModo());
    }

    @PutMapping("/config")
    public ConfigGateway configurar(@Valid @RequestBody ConfigGateway config) {
        cobrancaService.setModo(config.modo());
        return new ConfigGateway(cobrancaService.getModo());
    }
}
