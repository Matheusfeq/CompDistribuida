package com.br.unifor.districommerce.produtos.services;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.br.unifor.districommerce.produtos.model.ItemPreco;
import com.br.unifor.districommerce.produtos.model.Produto;
import com.br.unifor.districommerce.produtos.repositories.CategoriaRepository;
import com.br.unifor.districommerce.produtos.repositories.ProdutoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class ProdutoService {

    private final ProdutoRepository repository;
    private final CategoriaRepository categoriaRepository;

    /** Lista só produtos ativos, filtrando por trecho do nome e, opcionalmente, por categoria. */
    public Page<Produto> listar(String busca, UUID categoriaId, Pageable pageable) {
        String nome = busca == null ? "" : busca.trim();
        if (categoriaId == null) {
            return repository.findByAtivoTrueAndNomeContainingIgnoreCase(nome, pageable);
        }
        return repository.findByAtivoTrueAndCategoriaIdAndNomeContainingIgnoreCase(categoriaId, nome, pageable);
    }

    public Produto buscar(UUID id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Produto não encontrado"));
    }

    @Transactional
    public Produto criar(Produto produto) {
        if (repository.existsBySku(produto.getSku())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "SKU já cadastrado");
        }
        validarCategoria(produto.getCategoriaId());
        List<ItemPreco> precosNormalizados = validarPrecos(produto.getQtAtacado(), produto.getPrecos());
        produto.setId(UUID.randomUUID());
        produto.setPrecos(precosNormalizados);
        return repository.save(produto);
    }

    @Transactional
    public Produto atualizar(UUID id, Produto dados) {
        Produto produto = buscar(id);
        if (!produto.getSku().equals(dados.getSku()) && repository.existsBySku(dados.getSku())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "SKU já cadastrado");
        }
        validarCategoria(dados.getCategoriaId());
        List<ItemPreco> precosNormalizados = validarPrecos(dados.getQtAtacado(), dados.getPrecos());
        produto.setSku(dados.getSku());
        produto.setNome(dados.getNome());
        produto.setDescricao(dados.getDescricao());
        produto.setImagemUrl(dados.getImagemUrl());
        produto.setCategoriaId(dados.getCategoriaId());
        produto.setQtAtacado(dados.getQtAtacado());
        produto.getPrecos().clear();
        produto.getPrecos().addAll(precosNormalizados);
        produto.setAtributos(dados.getAtributos());
        produto.setAtivo(dados.isAtivo());
        return repository.save(produto);
    }

    /** Remoção lógica: o produto some do catálogo, mas continua existindo para pedidos antigos. */
    @Transactional
    public void desativar(UUID id) {
        Produto produto = buscar(id);
        produto.setAtivo(false);
        repository.save(produto);
    }

    private void validarCategoria(UUID categoriaId) {
        if (categoriaId != null && !categoriaRepository.existsById(categoriaId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Categoria não existe");
        }
    }

    private List<ItemPreco> validarPrecos(Integer qtAtacado, List<ItemPreco> precos) {
        if (precos == null || precos.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O produto deve informar ao menos o preço de varejo (tipo 1)");
        }

        Map<Integer, BigDecimal> porTipo = new HashMap<>();
        for (ItemPreco item : precos) {
            if (item == null || item.getTipo() == null || item.getPreco() == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tipo e valor do preço são obrigatórios");
            }
            if (item.getTipo() != ItemPreco.TIPO_VAREJO && item.getTipo() != ItemPreco.TIPO_ATACADO) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tipo de catálogo inválido: use 1 (VAREJO) ou 2 (ATACADO)");
            }
            if (item.getPreco().compareTo(BigDecimal.ZERO) < 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O preço não pode ser negativo");
            }
            if (porTipo.put(item.getTipo(), item.getPreco()) != null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tipo de preço duplicado no produto: " + item.getTipo());
            }
        }

        BigDecimal precoVarejo = porTipo.get(ItemPreco.TIPO_VAREJO);
        if (precoVarejo == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Todo produto deve possuir preço de varejo (tipo 1)");
        }

        BigDecimal precoAtacado = porTipo.get(ItemPreco.TIPO_ATACADO);
        if (qtAtacado != null) {
            if (qtAtacado < 2) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "qtAtacado deve ser maior ou igual a 2");
            }
            if (precoAtacado == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Produto com qtAtacado definido exige preço de atacado (tipo 2)");
            }
            if (precoAtacado.compareTo(precoVarejo) >= 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O preço de atacado (tipo 2) deve ser menor que o preço de varejo (tipo 1)");
            }
        } else if (precoAtacado != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Para informar preço de atacado (tipo 2), defina também qtAtacado (>= 2)");
        }

        List<ItemPreco> resultado = new ArrayList<>();
        porTipo.entrySet().stream()
                .sorted(Comparator.comparingInt(Map.Entry::getKey))
                .forEach(e -> resultado.add(new ItemPreco(e.getKey(), e.getValue())));
        return resultado;
    }
}
