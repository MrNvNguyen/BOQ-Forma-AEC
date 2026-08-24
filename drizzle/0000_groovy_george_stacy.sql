CREATE TABLE `extraction_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_email` text NOT NULL,
	`original_file_name` text NOT NULL,
	`input_object_key` text NOT NULL,
	`output_object_key` text NOT NULL,
	`file_size` integer NOT NULL,
	`revit_version` text DEFAULT '2025' NOT NULL,
	`rule_set` text DEFAULT 'vn-general-v1' NOT NULL,
	`status` text DEFAULT 'uploading' NOT NULL,
	`aps_work_item_id` text,
	`progress` integer DEFAULT 0 NOT NULL,
	`error_message` text,
	`result_json` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `qs_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_email` text NOT NULL,
	`rule_set` text DEFAULT 'vn-general-v1' NOT NULL,
	`category` text NOT NULL,
	`family_pattern` text,
	`type_pattern` text,
	`parameter_name` text NOT NULL,
	`work_code` text NOT NULL,
	`work_name` text NOT NULL,
	`discipline` text NOT NULL,
	`formula` text NOT NULL,
	`unit` text NOT NULL,
	`factor` real DEFAULT 1 NOT NULL,
	`priority` integer DEFAULT 100 NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
