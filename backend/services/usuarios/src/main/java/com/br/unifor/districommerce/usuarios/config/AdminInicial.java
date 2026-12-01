package com.br.unifor.districommerce.usuarios.config;

import com.br.unifor.districommerce.usuarios.model.CadastroRequest;
import com.br.unifor.districommerce.usuarios.model.Usuario;
import com.br.unifor.districommerce.usuarios.repositories.UsuarioRepository;
import com.br.unifor.districommerce.usuarios.services.UsuarioService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;

/** Cria o primeiro ADMIN a partir de ADMIN_EMAIL/ADMIN_SENHA, já que o cadastro público só cria CLIENTE. */
@Component
@RequiredArgsConstructor
public class AdminInicial implements CommandLineRunner {

    private final UsuarioService usuarioService;
    private final UsuarioRepository repository;

    @Value("${admin.email}")
    private String email;
    @Value("${admin.senha}")
    private String senha;

    @Override
    public void run(String... args) {
        if (email.isBlank() || repository.existsByEmail(email.toLowerCase())) {
            return;
        }
        try {
            Usuario admin = usuarioService.cadastrar(new CadastroRequest("Administrador", email, senha), "ADMIN");
            admin.setEmailConfirmado(true); // conta semeada não passa pela confirmação por e-mail
            repository.save(admin);
        } catch (DataIntegrityViolationException e) {
            // outra réplica criou ao mesmo tempo
        }
    }
}
