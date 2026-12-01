package com.br.unifor.districommerce.usuarios.config;

import com.br.unifor.districommerce.usuarios.model.CadastroRequest;
import com.br.unifor.districommerce.usuarios.model.Endereco;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.repositories.UsuarioRepository;
import com.br.unifor.districommerce.usuarios.services.EnderecoService;
import com.br.unifor.districommerce.usuarios.services.UsuarioService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/**
 * Garante e sanitiza na subida uma conta CLIENTE padrão (com endereço de entrega pronto)
 * a partir de CLIENTE_EMAIL/CLIENTE_SENHA para testes imediatos do fluxo de compra.
 */
@Component
@RequiredArgsConstructor
public class ClienteInicial implements CommandLineRunner {

    private final UsuarioService usuarioService;
    private final UsuarioRepository usuarioRepository;
    private final EnderecoService enderecoService;
    private final PasswordEncoder passwordEncoder;

    @Value("${cliente.nome:Cliente Demonstração}")
    private String nome;

    @Value("${cliente.email:}")
    private String email;

    @Value("${cliente.senha:}")
    private String senha;

    @Override
    public void run(String... args) {
        if (email == null || email.isBlank() || senha == null || senha.isBlank()) {
            return;
        }

        String emailNormalizado = email.trim().toLowerCase();
        Usuario cliente = usuarioRepository.findByEmail(emailNormalizado).orElse(null);

        if (cliente == null) {
            try {
                cliente = usuarioService.cadastrar(
                        new CadastroRequest(nome.trim(), emailNormalizado, senha),
                        "CLIENTE"
                );
                cliente.setEmailConfirmado(true); // conta semeada não passa pela confirmação por e-mail
                cliente = usuarioRepository.save(cliente);
            } catch (DataIntegrityViolationException | ResponseStatusException e) {
                cliente = usuarioRepository.findByEmail(emailNormalizado).orElse(null);
            }
        } else {
            boolean alterado = false;
            if (!"CLIENTE".equals(cliente.getPapel())) {
                cliente.setPapel("CLIENTE");
                alterado = true;
            }
            if (!cliente.isEmailConfirmado()) {
                cliente.setEmailConfirmado(true);
                alterado = true;
            }
            if (!passwordEncoder.matches(senha, cliente.getSenhaHash())) {
                cliente.setSenhaHash(passwordEncoder.encode(senha));
                alterado = true;
            }
            if (alterado) {
                cliente = usuarioRepository.save(cliente);
            }
        }

        if (cliente != null && enderecoService.listar(cliente.getId()).isEmpty()) {
            Endereco padrao = new Endereco();
            padrao.setCep("60811905");
            padrao.setLogradouro("Av. Washington Soares");
            padrao.setNumero("1321");
            padrao.setComplemento("Bloco K");
            padrao.setBairro("Edson Queiroz");
            padrao.setCidade("Fortaleza");
            padrao.setUf("CE");
            enderecoService.adicionar(cliente.getId(), padrao);
        }
    }
}
