CREATE TABLE "instagram_config" (
	"chave" text PRIMARY KEY NOT NULL,
	"valor" text NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instagram_vinculos" (
	"igsid" text PRIMARY KEY NOT NULL,
	"numero" text NOT NULL,
	"por" text,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
