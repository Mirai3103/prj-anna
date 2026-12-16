DELETE FROM `conversations`
WHERE `mode` = 'chat'
	AND NOT EXISTS (
		SELECT 1 FROM `messages` WHERE `messages`.`conversation_id` = `conversations`.`id`
	)
	AND NOT EXISTS (
		SELECT 1 FROM `matches` WHERE `matches`.`conversation_id` = `conversations`.`id`
	);
