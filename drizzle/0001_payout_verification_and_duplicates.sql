ALTER TABLE `payments` ADD `is_duplicate` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `seller_profiles` ADD `payout_verified_at` integer;