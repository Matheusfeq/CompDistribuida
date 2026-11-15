package com.br.unifor.districommerce.produtos.services;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import com.br.unifor.districommerce.produtos.model.Categoria;
import com.br.unifor.districommerce.produtos.model.ItemPreco;
import com.br.unifor.districommerce.produtos.model.Produto;
import com.br.unifor.districommerce.produtos.model.ResultadoImportacao;
import com.br.unifor.districommerce.produtos.model.ResultadoImportacao.ErroImportacao;
import com.br.unifor.districommerce.produtos.repositories.CategoriaRepository;
import lombok.RequiredArgsConstructor;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/**
 * Carga de produtos por CSV. Cada linha vira um produto pelo mesmo caminho do cadastro manual
 * (ProdutoService.criar), então valem as mesmas regras de SKU, categoria e preços.
 * Cada linha é independente: uma linha com erro não impede as outras.
 */
@Service
@RequiredArgsConstructor
public class ImportacaoProdutoService {

    public static final int MAX_LINHAS = 1000;
    private static final List<String> COLUNAS_OBRIGATORIAS = List.of("sku", "nome", "preco_varejo");

    private final ProdutoService produtoService;
    private final CategoriaRepository categoriaRepository;

    public ResultadoImportacao importar(MultipartFile arquivo) {
        if (arquivo == null || arquivo.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Envie um arquivo CSV no campo 'arquivo'");
        }

        List<CSVRecord> linhas = lerLinhas(arquivo);
        if (linhas.size() > MAX_LINHAS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O arquivo passa do limite de " + MAX_LINHAS + " produtos");
        }

        // Categoria é informada pelo nome; carrega todas uma vez só
        Map<String, Categoria> categoriasPorNome = new HashMap<>();
        for (Categoria c : categoriaRepository.findAll()) {
            categoriasPorNome.putIfAbsent(c.getNome().trim().toLowerCase(), c);
        }

        int criados = 0;
        List<ErroImportacao> erros = new ArrayList<>();
        for (CSVRecord linha : linhas) {
            long numeroLinha = linha.getRecordNumber() + 1; // +1 por causa do cabeçalho
            String sku = valor(linha, "sku");
            try {
                produtoService.criar(montarProduto(linha, categoriasPorNome));
                criados++;
            } catch (ResponseStatusException e) {
                erros.add(new ErroImportacao(numeroLinha, sku, e.getReason()));
            } catch (IllegalArgumentException e) {
                erros.add(new ErroImportacao(numeroLinha, sku, e.getMessage()));
            } catch (DataIntegrityViolationException e) {
                erros.add(new ErroImportacao(numeroLinha, sku, "Rejeitado pelo banco (SKU duplicado ou campo grande demais)"));
            }
        }
        return new ResultadoImportacao(linhas.size(), criados, erros);
    }

    private List<CSVRecord> lerLinhas(MultipartFile arquivo) {
        String conteudo;
        try {
            conteudo = new String(arquivo.getBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Não foi possível ler o arquivo");
        }
        if (conteudo.startsWith("﻿")) {
            conteudo = conteudo.substring(1); // BOM que o Excel coloca em "CSV UTF-8"
        }

        // O modelo usa ';' (padrão do Excel em português); aceita ',' se o cabeçalho vier assim
        String cabecalho = conteudo.lines().findFirst().orElse("");
        char separador = cabecalho.contains(";") ? ';' : ',';

        CSVFormat formato = CSVFormat.DEFAULT.builder()
                .setDelimiter(separador)
                .setHeader()
                .setSkipHeaderRecord(true)
                .setIgnoreHeaderCase(true)
                .setIgnoreEmptyLines(true)
                .setTrim(true)
                .build();

        try (CSVParser parser = CSVParser.parse(conteudo, formato)) {
            List<String> colunas = parser.getHeaderNames().stream().map(String::toLowerCase).toList();
            for (String obrigatoria : COLUNAS_OBRIGATORIAS) {
                if (!colunas.contains(obrigatoria)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Coluna obrigatória ausente no cabeçalho: " + obrigatoria);
                }
            }
            return parser.getRecords();
        } catch (IOException | IllegalArgumentException | IllegalStateException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "CSV inválido: " + e.getMessage());
        }
    }

    private Produto montarProduto(CSVRecord linha, Map<String, Categoria> categoriasPorNome) {
        String sku = valor(linha, "sku");
        String nome = valor(linha, "nome");
        if (sku.isEmpty()) {
            throw new IllegalArgumentException("SKU é obrigatório");
        }
        if (nome.isEmpty()) {
            throw new IllegalArgumentException("Nome é obrigatório");
        }
        if (sku.length() > 50 || nome.length() > 200) {
            throw new IllegalArgumentException("SKU passa de 50 caracteres ou nome passa de 200");
        }

        Produto produto = new Produto();
        produto.setSku(sku);
        produto.setNome(nome);
        produto.setDescricao(vazioComoNulo(valor(linha, "descricao")));
        produto.setImagemUrl(vazioComoNulo(valor(linha, "imagem_url")));

        String nomeCategoria = valor(linha, "categoria");
        if (!nomeCategoria.isEmpty()) {
            Categoria categoria = categoriasPorNome.get(nomeCategoria.toLowerCase());
            if (categoria == null) {
                throw new IllegalArgumentException("Categoria não existe: " + nomeCategoria);
            }
            produto.setCategoriaId(categoria.getId());
        }

        List<ItemPreco> precos = new ArrayList<>();
        precos.add(new ItemPreco(ItemPreco.TIPO_VAREJO, lerDecimal(valor(linha, "preco_varejo"), "preco_varejo")));
        String precoAtacado = valor(linha, "preco_atacado");
        if (!precoAtacado.isEmpty()) {
            precos.add(new ItemPreco(ItemPreco.TIPO_ATACADO, lerDecimal(precoAtacado, "preco_atacado")));
        }
        produto.setPrecos(precos);

        String qtAtacado = valor(linha, "qt_atacado");
        if (!qtAtacado.isEmpty()) {
            try {
                produto.setQtAtacado(Integer.parseInt(qtAtacado));
            } catch (NumberFormatException e) {
                throw new IllegalArgumentException("qt_atacado deve ser um número inteiro: " + qtAtacado);
            }
        }
        return produto;
    }

    /** Aceita "1299.90", "1299,90" e "1.299,90". */
    private BigDecimal lerDecimal(String texto, String coluna) {
        if (texto.isEmpty()) {
            throw new IllegalArgumentException(coluna + " é obrigatório");
        }
        String normalizado = texto.contains(",") ? texto.replace(".", "").replace(",", ".") : texto;
        try {
            return new BigDecimal(normalizado);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(coluna + " inválido: " + texto);
        }
    }

    private String valor(CSVRecord linha, String coluna) {
        return linha.isMapped(coluna) && linha.isSet(coluna) ? linha.get(coluna).trim() : "";
    }

    private String vazioComoNulo(String texto) {
        return texto.isEmpty() ? null : texto;
    }
}
