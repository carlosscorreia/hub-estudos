-- Seed inicial do catálogo (idempotente para origem = 'sistema')

delete from public.catalogo_cursos where origem = 'sistema';

insert into public.catalogo_cursos (nome, categoria, instituicao_padrao, origem, aprovado, materias)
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
  );
