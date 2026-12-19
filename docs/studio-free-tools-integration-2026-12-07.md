# Integração oficial — ferramentas gratuitas Studio

Base oficial 60df7bf558557175e41a7a61dbb3bc37c764761f. Arquivo privado V9 blob a15871e36a2348f2a69a4944ad511528b5580601 (33 entradas, CRC verificado nesta transferência).

- 30 ferramentas adicionais, rotas /ferramentas/<slug>/, sem substituir as três ferramentas oficiais existentes.
- Catálogo oficial passa a ligar as 33 ferramentas; sitemap usa a lista do mesmo builder. Prévia preserva noindex.
- Scripts internos passam a arquivos JS locais durante o build; CSP não é relaxada. Mantém connect-src none nos novos documentos.
- Não publica material financeiro experimental, não aplica SQL nem altera pagamentos ou permissões.

Esta integração precisa de CI, prova de navegador no artefato gerado, revisão de links e verificação da publicação. Verificações de CRC e sintaxe JS na extração não equivalem a homologação dos navegadores. A revisão de QR/cartão permanece separada para evitar substituir a implementação oficial ou o PR #1432.
