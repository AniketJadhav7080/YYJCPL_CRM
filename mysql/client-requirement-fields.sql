-- Add the Client and Requirement fields used by the CRM forms.
-- Safe to run more than once on MariaDB/MySQL (Hostinger/phpMyAdmin compatible).

drop procedure if exists yy_add_cr_column;
delimiter $$
create procedure yy_add_cr_column(in t_name varchar(64), in c_name varchar(64), in c_def text)
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = database() and table_name = t_name and column_name = c_name
  ) then
    set @yy_ddl = concat('alter table `', t_name, '` add column `', c_name, '` ', c_def);
    prepare yy_stmt from @yy_ddl;
    execute yy_stmt;
    deallocate prepare yy_stmt;
  end if;
end$$
delimiter ;

call yy_add_cr_column('clients', 'services', 'text');
call yy_add_cr_column('clients', 'coordinator_name', 'text');
call yy_add_cr_column('clients', 'coordinator_contact', 'text');
call yy_add_cr_column('clients', 'assigned_person', 'text');

call yy_add_cr_column('requirements', 'ticket_no', 'varchar(100)');
call yy_add_cr_column('requirements', 'services', 'text');
call yy_add_cr_column('requirements', 'additional_service', 'text');
call yy_add_cr_column('requirements', 'opening_date', 'date');
call yy_add_cr_column('requirements', 'assigned_person', 'text');

drop procedure if exists yy_add_cr_column;
