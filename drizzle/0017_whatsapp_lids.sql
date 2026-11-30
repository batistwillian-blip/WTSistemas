CREATE TABLE "whatsapp_lids" (
	"lid" text PRIMARY KEY NOT NULL,
	"numero" text,
	"nome" text,
	"procurado_em" timestamp with time zone,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
