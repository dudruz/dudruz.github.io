# Cume

App de rotina a dois. Site estático (GitHub Pages) + Supabase (projeto `cume`).

- `index.html`: telas e regras do jogo.
- `nuvem.js`: login, sincronização, conversa, desafios e avisos.
- `sw.js`: abre sem internet e mostra as notificações. Ao trocar arquivos da casca, suba o número em `C`.
- `vendor/supabase.js`: biblioteca oficial, versão 2.121.0.

A chave em `nuvem.js` é a pública. A privacidade é garantida pelas regras (RLS) no banco.
Contas só são criadas com código de convite, de uso único. Nunca coloque códigos, senhas ou a chave `service_role` neste repositório.
