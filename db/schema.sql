create table if not exists counters (
  key text not null,
  day date not null,
  n int not null,
  primary key (key, day)
);

create table if not exists spend (
  month text primary key,
  usd numeric not null
);
