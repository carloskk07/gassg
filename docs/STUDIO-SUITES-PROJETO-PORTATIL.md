# Studio — projeto privado portátil de suíte

Exportação voluntária de projeto completo validado (não aceita rascunho incompleto), identidade, orçamento, cenários e planejamento, com confirmação de dados privados. JSON UTF-8 até 256 KiB, schema versionado, validação pelos motores existentes, limites 20/10/50 e IDs canônicos da UI. Importação com revisão explícita; alterações posteriores invalidam importações pendentes. Restaurar substitui dados atuais e invalida arquivos antigos. Não é criptografado, não inclui recibos, autorização ou direito comercial, não usa storage do navegador, upload ou banco. Testes Node de 50 roundtrips e Chromium de exportação, rejeição, descarte, restauração e regeneração escritos, pendentes de CI. Sem rota pública nem oferta.

Integração ao build de validação da Central Pro: módulo incluído somente no opt-in do portal Cliente; testes de build e Central verificam a presença da função. Sem ativar o preview de produção.
