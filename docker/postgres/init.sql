-- Applied once, only when the data volume is first created.
-- Integration tests use this database so they do not share rows with local development.
CREATE DATABASE workspace_test;
