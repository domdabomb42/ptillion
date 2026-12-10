DROP INDEX IF EXISTS one_daily_per_player;
CREATE UNIQUE INDEX IF NOT EXISTS one_daily_per_player_set ON runs(player,date,question_set) WHERE mode='daily';
