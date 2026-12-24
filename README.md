# vibecoding-devtools

Kit de rules, skills, hooks e modelos para desenvolvimento com IA em Claude Code, Codex e Antigravity. O esforço
acompanha o risco: trocar um ícone leva minutos; mexer com dinheiro, contas ou segredos recebe contrato, testing e
revisões.

O kit integra o [ECC](https://github.com/affaan-m/ECC) e o [Impeccable](https://github.com/pbakaus/impeccable), e
instala as skills que as rules tornam obrigatórias, tudo das fontes oficiais e em versões fixadas:

| Trabalho | Skills obrigatórias |
|---|---|
| Interface e design | Impeccable e [Hallmark](https://github.com/Nutlope/hallmark) |
| Código | [Ponytail](https://github.com/DietrichGebert/ponytail) |
| Risco alto e auditorias de segurança | [security-audit](https://github.com/cloudflare/security-audit-skill), da Cloudflare |

## Instalação

```bash
npx vibecoding-devtools@2.3.0 install    # instala pelo painel
npx vibecoding-devtools@2.3.0 update     # reutiliza as escolhas salvas
npx vibecoding-devtools@2.3.0 uninstall  # remove só o que o kit instalou
```

Alternativa pelo GitHub: `npx github:Or4cu1o/vibecoding-devtools#v2.3.0 install` (aceita os mesmos comandos).

Requer Node 22+ e git. O instalador detecta Claude Code, Codex e Antigravity, mostra o plano e só grava depois da
confirmação. Use `--dry-run` para apenas conferir o plano. Detalhes no [guia do instalador](docs/installer.md).

## Conteúdo

| Pasta | O que tem |
|---|---|
| [`rules/`](rules/) | regras de risco, testes, modelos, contexto e uso do Maestri |
| [`skills/`](skills/) | triagem de risco, revisão de segurança, migração de modelo e operação do Maestri |
| [`templates/`](templates/) | `AGENTS.md` e `CLAUDE.md` para projetos, e `.coderabbit.yaml` |
| [Hooks](hooks/README.md) | `secret-scan`, `maestri-protocol`, `full-suite`, `required-skills` e `update-check` (aviso de versão nova) |
| [`team/`](team/README.md) | equipe de 13 agentes para o Maestri (roles, notas, partitura `vibecoding-devtools`), instalada com `npx vibecoding-devtools team`; sem o Maestri, os especialistas viram subagentes do Claude Code com `--subagents` |
| [`docs/`](docs/) | instalação, compatibilidade, Maestri em máquina remota e justificativas das regras |

O `secret-scan` verifica segredos com gitleaks antes de commits. O `maestri-protocol` valida mensagens e exige o
pacote Maestri. O `full-suite` aplica um bloqueio contornável a suítes completas em repositórios com CI; para uma
execução intencional, inclua `VIBECODING_FULL_SUITE=1` no comando. O `required-skills` nega, no Claude Code, a edição
de um arquivo de interface ou de código enquanto as skills de design e o Ponytail não estiverem carregados. O
`security-audit`, skills não instaladas, escrita pelo shell e as outras CLIs dependem da rule e dos prompts.

No escopo de projeto, os hooks são copiados para `.vibecoding-devtools/hooks/` dentro do repositório e registrados nos
arquivos de projeto de cada CLI. Versione esses arquivos para toda a equipe receber os hooks. No Codex, cada pessoa
os aprova uma vez em `/hooks`; mudanças nos hooks exigem nova aprovação.

Consulte a [compatibilidade entre as CLIs](docs/cli-compatibility.md) e as
[justificativas das regras](docs/rules-rationale.md).

## Licença

[MIT](LICENSE).
