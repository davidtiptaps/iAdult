CREATE TABLE `sync_mutations` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`status` text NOT NULL,
	`reason` text,
	`at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `items` ADD `field_clocks` text DEFAULT '{}' NOT NULL;