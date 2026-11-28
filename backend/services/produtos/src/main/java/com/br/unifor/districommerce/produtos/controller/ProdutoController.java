package com.br.unifor.districommerce.produtos.controller;

import java.util.UUID;

import com.br.unifor.districommerce.produtos.model.Produto;
import com.br.unifor.districommerce.produtos.model.ResultadoImportacao;
import com.br.unifor.districommerce.produtos.services.ImportacaoProdutoService;
import com.br.unifor.districommerce.produtos.services.ProdutoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/produtos")
@RequiredArgsConstructor
public class ProdutoController {

    private final ProdutoService produtoService;
    private final ImportacaoProdutoService importacaoService;

    // Ex.: GET /produtos?busca=smart&categoriaId=...&page=0&size=20&sort=preco,asc
    @GetMapping
    public Page<Produto> listar(@RequestParam(required = false) String busca,
                                @RequestParam(required = false) UUID categoriaId,
                                @PageableDefault(size = 20, sort = "nome") Pageable pageable) {
        return produtoService.listar(busca, categoriaId, pageable);
    }

    @GetMapping("/{id}")
    public Produto buscar(@PathVariable UUID id) {
        return produtoService.buscar(id);
    }

    @PostMapping
    public ResponseEntity<Produto> criar(@Valid @RequestBody Produto produto) {
        return ResponseEntity.status(HttpStatus.CREATED).body(produtoService.criar(produto));
    }

    // Carga em lote: multipart/form-data com o campo "arquivo" (CSV separado por ';')
    @PostMapping(value = "/importacao", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResultadoImportacao importar(@RequestParam("arquivo") MultipartFile arquivo) {
        return importacaoService.importar(arquivo);
    }

    @PutMapping("/{id}")
    public Produto atualizar(@PathVariable UUID id, @Valid @RequestBody Produto produto) {
        return produtoService.atualizar(id, produto);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> desativar(@PathVariable UUID id) {
        produtoService.desativar(id);
        return ResponseEntity.noContent().build();
    }
}
