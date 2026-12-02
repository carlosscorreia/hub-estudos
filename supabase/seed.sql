-- Seed inicial do catálogo (idempotente sem sobrescrever edições em cursos já existentes)

insert into public.catalogo_cursos (nome, categoria, instituicao_padrao, origem, aprovado, materias)
select v.nome, v.categoria, v.instituicao_padrao, v.origem, v.aprovado, v.materias
from (
  values
    (
      'Técnico em Informática',
      'Técnico',
      'SENAI',
      'sistema',
      true,
      '[
        {"nome": "Redes", "assuntos": ["Modelo OSI", "TCP/IP", "Sub-redes"]},
        {"nome": "Sistemas Operacionais", "assuntos": ["Linux", "Windows Server", "Virtualização"]}
      ]'::jsonb
    ),
    (
      'Desenvolvimento Web',
      'Técnico',
      'SENAI',
      'sistema',
      true,
      '[
        {"nome": "HTML e CSS", "assuntos": ["Semântica HTML5", "Flexbox", "Grid", "Responsividade"]},
        {"nome": "JavaScript", "assuntos": ["DOM", "Fetch API", "ES6+"]},
        {"nome": "Backend", "assuntos": ["Node.js", "Express", "REST API"]}
      ]'::jsonb
    ),
    (
      'Redes de Computadores',
      'Técnico',
      'SENAI',
      'sistema',
      true,
      '[
        {"nome": "Fundamentos", "assuntos": ["Cabeamento", "Switches", "Roteadores"]},
        {"nome": "Segurança", "assuntos": ["Firewall", "VPN", "Criptografia"]}
      ]'::jsonb
    ),
    (
      'Técnico em Desenvolvimento de Sistemas',
      'Técnico',
      'SENAI',
      'sistema',
      true,
      '[
        {"nome": "Banco de Dados", "assuntos": ["SQL Básico", "PostgreSQL", "Modelagem", "Normalização"]},
        {"nome": "POO com Java", "assuntos": ["Classes", "Herança", "Polimorfismo", "Interfaces"]},
        {"nome": "Desenvolvimento Web", "assuntos": ["HTML/CSS", "JavaScript", "APIs REST"]}
      ]'::jsonb
    )
) as v (nome, categoria, instituicao_padrao, origem, aprovado, materias)
where not exists (
  select 1
  from public.catalogo_cursos c
  where c.origem = 'sistema' and c.nome = v.nome
);
