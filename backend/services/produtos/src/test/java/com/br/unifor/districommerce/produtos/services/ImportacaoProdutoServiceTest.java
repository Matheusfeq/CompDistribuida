package com.br.unifor.districommerce.produtos.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import com.br.unifor.districommerce.produtos.model.Categoria;
import com.br.unifor.districommerce.produtos.model.ItemPreco;
import com.br.unifor.districommerce.produtos.model.Produto;
import com.br.unifor.districommerce.produtos.model.ResultadoImportacao;
import com.br.unifor.districommerce.produtos.repositories.CategoriaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

@ExtendWith(MockitoExtension.class)
class ImportacaoProdutoServiceTest {

    @Mock
    private ProdutoService produtoService;
    @Mock
    private CategoriaRepository categoriaRepository;

    private ImportacaoProdutoService service;

    @BeforeEach
    void setUp() {
        service = new ImportacaoProdutoService(produtoService, categoriaRepository);
    }

    @Test
    void importaCsvDoExcelComPontoEVirgulaBomEDecimalBrasileiro() {
        Categoria perifericos = new Categoria();
        perifericos.setId(UUID.randomUUID());
        perifericos.setNome("Periféricos");
        when(categoriaRepository.findAll()).thenReturn(List.of(perifericos));

        ResultadoImportacao resultado = service.importar(csv("""
                ﻿sku;nome;categoria;preco_varejo;qt_atacado;preco_atacado
                PERIF-010;Mouse;periféricos;1.299,90;10;1.100,00
                """));

        assertThat(resultado.total()).isEqualTo(1);
        assertThat(resultado.criados()).isEqualTo(1);
        assertThat(resultado.erros()).isEmpty();

        ArgumentCaptor<Produto> produto = ArgumentCaptor.forClass(Produto.class);
        verify(produtoService).criar(produto.capture());
        assertThat(produto.getValue().getCategoriaId()).isEqualTo(perifericos.getId());
        assertThat(produto.getValue().getQtAtacado()).isEqualTo(10);
        assertThat(produto.getValue().getPrecos()).extracting(ItemPreco::getPreco)
                .usingElementComparator(BigDecimal::compareTo)
                .containsExactly(new BigDecimal("1299.90"), new BigDecimal("1100.00"));
    }

    @Test
    void aceitaCsvSeparadoPorVirgula() {
        when(categoriaRepository.findAll()).thenReturn(List.of());

        ResultadoImportacao resultado = service.importar(csv("""
                sku,nome,preco_varejo
                A-1,Cabo,19.90
                A-2,Adaptador,29.90
                """));

        assertThat(resultado.criados()).isEqualTo(2);
        verify(produtoService, times(2)).criar(any());
    }

    @Test
    void linhaComErroNaoImpedeAsOutrasEVoltaNoRelatorioComNumeroDaLinha() {
        when(categoriaRepository.findAll()).thenReturn(List.of());
        when(produtoService.criar(any())).thenAnswer(inv -> {
            Produto produto = inv.getArgument(0);
            if ("DUP-1".equals(produto.getSku())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "SKU já cadastrado");
            }
            return produto;
        });

        ResultadoImportacao resultado = service.importar(csv("""
                sku;nome;preco_varejo
                OK-1;Teclado;150,00
                DUP-1;Teclado repetido;150,00
                OK-2;Monitor;abc
                ;Sem SKU;10,00
                """));

        assertThat(resultado.total()).isEqualTo(4);
        assertThat(resultado.criados()).isEqualTo(1);
        assertThat(resultado.erros()).extracting(ResultadoImportacao.ErroImportacao::linha)
                .containsExactly(3L, 4L, 5L);
        assertThat(resultado.erros()).extracting(ResultadoImportacao.ErroImportacao::mensagem)
                .containsExactly("SKU já cadastrado", "preco_varejo inválido: abc", "SKU é obrigatório");
    }

    @Test
    void rejeitaCategoriaQueNaoExiste() {
        when(categoriaRepository.findAll()).thenReturn(List.of());

        ResultadoImportacao resultado = service.importar(csv("""
                sku;nome;categoria;preco_varejo
                A-1;Cabo;Inexistente;10,00
                """));

        assertThat(resultado.criados()).isZero();
        assertThat(resultado.erros()).singleElement()
                .satisfies(e -> assertThat(e.mensagem()).contains("Categoria não existe"));
    }

    @Test
    void rejeitaArquivoSemColunaObrigatoria() {
        assertThatThrownBy(() -> service.importar(csv("""
                sku;nome
                A-1;Cabo
                """)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("preco_varejo");
        verifyNoInteractions(produtoService);
    }

    @Test
    void rejeitaArquivoVazio() {
        MockMultipartFile vazio = new MockMultipartFile("arquivo", "vazio.csv", "text/csv", new byte[0]);

        assertThatThrownBy(() -> service.importar(vazio))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Envie um arquivo CSV");
    }

    private MockMultipartFile csv(String conteudo) {
        return new MockMultipartFile("arquivo", "produtos.csv", "text/csv", conteudo.getBytes(StandardCharsets.UTF_8));
    }
}
