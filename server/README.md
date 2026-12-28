# SeekFit server

One small program, [PocketBase](https://pocketbase.io), keeps the accounts and backups. The app works without it. The phone holds everything, and the server keeps a copy.

- `pb_migrations`: the tables and who may read them
- `pb_hooks/main.pb.js`: invitation codes, one phone at a time, clearing old backups
- `setup.sh`: installs or updates it on Ubuntu, with an encrypted address

## Install or update

Point a domain name at the server and open TCP ports 80 and 443 in the cloud provider's network rules. Then copy this folder to the server and run:

```sh
sudo ./setup.sh your.domain
```

## Invite someone

```sh
sudo seekfit invite
```

prints a code for one new account.

## Someone forgot their password

```sh
sudo seekfit password someone@example.org
```

asks for a new one. Their backups stay.

## Room for photos

An account may keep 2000 photos. The hidden originals of cut-outs do not count, so the server accepts up to three files for each photo. The app says so when it is full, and tells people to contact Ania. Change the name in `pb_hooks/main.pb.js` and `mobile/src` if you run your own server.

```sh
sudo seekfit limit someone@example.org        # how full the account is
sudo seekfit limit someone@example.org 3000   # more room
```

## Test

```sh
POCKETBASE=path/to/pocketbase node --test tests/*.test.ts
```

starts the real program with an empty database.
