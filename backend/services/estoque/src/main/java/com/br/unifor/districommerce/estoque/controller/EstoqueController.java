package com.br.unifor.districommerce.estoque.controller;

import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.estoque.model.AjusteEstoqueRequest;
import com.br.unifor.districommerce.estoque.model.ItemEstoque;
import com.br.unifor.districommerce.estoque.services.EstoqueService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/estoque")
@RequiredArgsConstructor
public class EstoqueController {

    private final EstoqueService estoqueService;

    @GetMapping
    public List<ItemEstoque> listar(@RequestParam(required = false) List<UUID> produtoIds) {
        return estoqueService.listar(produtoIds);
    }

    @GetMapping("/{produtoId}")
    public ItemEstoque buscar(@PathVariable UUID produtoId) {
        return estoqueService.buscar(produtoId);
    }

    @PutMapping("/{produtoId}")
    public ItemEstoque ajustar(@PathVariable UUID produtoId,
                               @Valid @RequestBody AjusteEstoqueRequest request) {
        return estoqueService.ajustar(produtoId, request.disponivel());
    }
}
