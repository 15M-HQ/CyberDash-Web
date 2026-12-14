# Canjeo de códigos 15M

Esta carpeta prepara el sistema de códigos sin publicar nada todavía.

## 1. SQL que hay que pegar en Supabase

En Supabase entra en **SQL Editor → New query**, pega todo el contenido de
[`canjear_codigos.sql`](./canjear_codigos.sql) y pulsa **Run**.

Ese SQL crea:

- `public.redeem_codes`: códigos maestros. Solo los crea el generador local con `service_role`.
- `public.code_redemptions`: historial para que un mismo piloto no pueda repetir código.
- `public.redeem_code(text)`: función que llama la web con la sesión del piloto.
- Políticas RLS: nadie desde la web puede leer los códigos ni insertar recompensas directamente.

La recompensa se aplica sobre `public.player_profiles`, que es la tabla que ya usa el juego:

- Nave → añade el `id` a `unlocked_ships`.
- Mejora → suma niveles en `upgrades` (máximo 5).
- Cristales → suma `crystals`.

Antes de ejecutarlo, asegúrate de haber ejecutado también el SQL base del juego
(`/home/diego/CyberDash/supabase_setup.sql`), porque crea `player_profiles`.

## 2. Configuración pública de la web

`assets/cyberdash.js` ya incluye la config pública (no es un secreto):

```js
const SUPABASE_URL = 'https://vcebgixksktaucwfxovg.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ptMjHmn998NiN8gGEb7W6A_KZwktW3R';
```

Es la misma que usa el juego. No pongas nunca la clave `service_role` en la web.

## 3. Generar códigos para imprimir

Abre en tu navegador local:

```text
/home/diego/Programs/Generador-Codigos-15M.html
```

Pasos:

1. Elige recompensa, cantidad/niveles, usos por código y número de códigos.
2. Pulsa **GENERAR CÓDIGOS + SQL**.
3. Pulsa **COPIAR SQL** y pega en Supabase → SQL Editor → New query → Run.
4. Pulsa **IMPRIMIR PARA PAPEL**.

El generador crea códigos `0000-0000-0000-0000` con números aleatorios criptográficos
y genera el `INSERT` listo para pegar. No usa claves secretas en el navegador (Supabase
bloquea `sb_secret_` en contextos de navegador).

## 4. ids que debe usar el generador

Deben coincidir exactamente con `scripts/main.gd`:

| Tipo | id | Nombre |
|---|---|---|
| ship | `viper_cyan` | Viper MK-I |
| ship | `crimson_fury` | Crimson Fury |
| ship | `toxic_phantom` | Toxic Phantom |
| ship | `solar_gold` | Solar Sovereign |
| ship | `omega_void` | Omega Void |
| upgrade | `shieldDuration` | Generador de Escudo |
| upgrade | `crystalMagnet` | Imán Cuántico |
| upgrade | `weaponPower` | Cañón Doble Plasma |
| crystals | `crystals` | Cristales |

Para mejoras, `amount` es el número de niveles que se suman (1 por defecto, máximo 5).

## 5. Probar el canjeo

1. Crea un código de prueba con el generador.
2. Entra en la web local con un usuario de Supabase (mismo correo/contraseña del juego).
3. Escribe los 16 dígitos y pulsa **Canjear código**.
4. Comprueba en Supabase:

```sql
select code, uses, max_uses from public.redeem_codes order by created_at desc limit 5;
select * from public.code_redemptions order by redeemed_at desc limit 5;
select id, unlocked_ships, upgrades, crystals from public.player_profiles where id = auth.uid();
```

## 6. Publicación

La web tiene varias páginas reales: `index.html`, `tienda.html`, `hangar.html` y `descargas.html`, con estilos y lógica compartida en `assets/`.

Cuando se apruebe:

1. Commit y push a `15M-HQ/CyberDash-Web` en `main`.
2. Vercel despliega automáticamente por push. No hace falta Vercel CLI.
