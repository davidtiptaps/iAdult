CREATE TABLE `reminder_events` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`due_date` text NOT NULL,
	`kind` text NOT NULL,
	`user_id` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `reminder_events_unique` ON `reminder_events` (`item_id`,`due_date`,`kind`,`user_id`);