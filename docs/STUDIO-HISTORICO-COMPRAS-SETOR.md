# Studio — histórico privado dos pacotes

Ação history autenticada, consulta canônica do titular, 100 produtos, 10 itens por página, cursor de microssegundos, projeção sem IDs do PSP, payload ou dados privados. Não emite Pix nem libera produto. Reutiliza interface histórica com produto e valor individual. Estado de pagamento conservador, não promete entrega a partir de recibo. Falta montagem de recuperação no portal, teste do endpoint e implantação; release ainda fechado. Teste sintético escrito, CI pendente.

Composição candidata da retomada do pedido pelo histórico: recuperação de Pix e download dos bytes originais após confirmação; proíbe request/intent/deliver, fixa pedido e produto, descarta montagem anterior e sessão antiga. Teste de contrato para 100 produtos, sem nova cobrança. Ainda precisa montar na conta e testar navegador/Edge de ponta a ponta. Pedidos pagos sem entrega ainda precisam de fluxo de retomada do projeto personalizado.
