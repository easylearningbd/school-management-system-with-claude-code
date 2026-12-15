-- AlterTable
ALTER TABLE `user` ADD COLUMN `display_username` VARCHAR(30) NULL,
    ADD COLUMN `username` VARCHAR(30) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `user_username_key` ON `user`(`username`);
