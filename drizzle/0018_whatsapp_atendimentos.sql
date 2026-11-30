CREATE TABLE "whatsapp_atendimentos" (
	"jid" text PRIMARY KEY NOT NULL,
	"finalizado_em" timestamp with time zone,
	"finalizado_por" text,
	"reaberto_em" timestamp with time zone
);
