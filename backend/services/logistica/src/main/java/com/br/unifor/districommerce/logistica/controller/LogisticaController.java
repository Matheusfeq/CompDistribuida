package com.br.unifor.districommerce.logistica.controller;

import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.logistica.model.Rastreio;
import com.br.unifor.districommerce.logistica.model.Veiculo;
import com.br.unifor.districommerce.logistica.services.LogisticaService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/logistica")
@RequiredArgsConstructor
public class LogisticaController {

    private final LogisticaService logisticaService;

    @GetMapping("/entregas/{pedidoId}")
    public Rastreio rastrear(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID pedidoId) {
        UUID usuarioId = UUID.fromString(jwt.getSubject());
        boolean isAdmin = "ADMIN".equals(jwt.getClaimAsString("papel"));
        return logisticaService.rastrear(pedidoId, usuarioId, isAdmin);
    }

    @GetMapping("/admin/veiculos")
    public List<Veiculo> listarVeiculos() {
        return logisticaService.listarVeiculos();
    }
}
