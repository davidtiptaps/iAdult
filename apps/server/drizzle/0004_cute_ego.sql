CREATE TABLE `files` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`uploader_id` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`content_hash` text NOT NULL,
	`stored_hash` text NOT NULL,
	`sensitive` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
