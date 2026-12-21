# QA-11: Звіт наскрізних негативних перевірок безпеки та RBAC

- **Тестовий набір:** `src/tests/qa/qa11-security-rbac.integration.test.js`
- **Середовище:** живий API (`VITE_SMARTMENU_API_URL`), Vitest `5.1.0`, Node.js `v22.22.2`
- **Загальний результат:** **PASS (6/6 груп сценаріїв, усі перевірки пройдено)**

## Матриця перевірок

| № | Роль / Контекст | Перевірені операції | Очікуваний код | Фактичний код | Статус |
|---|---|---|---|---|---|
| 1 | Гість (без JWT) і підроблений JWT | `/auth/me`, `PATCH /auth/me`, рейтинг, відгук, `/reviews/mine/history`, рекомендації страв і закладів, `/admin/users`, `/admin/restaurants/{id}/dishes` | `401` | `401` на всіх 10 запитах | PASS |
| 2 | `RegisteredUser` | `/admin/users`, `/admin/restaurants`, `/admin/reviews`, категорії, страви, стоп-лист, архівація | `403` | `403` на всіх 7 запитах | PASS |
| 3 | `RestaurantAdmin` (чужий заклад) | Категорії, страви, стоп-лист, архівація, рейтинг-аналітика, рекомендаційна аналітика чужого закладу | `403` | `403` на всіх 6 запитах | PASS |
| 4 | `RestaurantAdmin` → `SystemAdmin` | `/admin/users`, `/admin/restaurants`, `/admin/reviews` | `403` | `403` на всіх 3 запитах | PASS |
| 5 | `SystemAdmin` → меню закладу | `GET /admin/restaurants/{id}/dishes`, `PATCH .../archive` | `403` | `403` на обох запитах | PASS |
| 6 | Чужі дані (`User B` → дані `User A`) | `PUT /reviews/{id}`, `DELETE /reviews/{id}` → `403`; клік за чужим `clientEventId` → `404`; повторний показ із чужим `clientEventId` → `409` | `403` / `404` / `409` | `403`, `403`, `404`, `409` | PASS |
| 7 | Старий JWT заблокованого користувача | Валідний JWT (`200` до блокування) → `PATCH /admin/users/{id}/active { isActive: false }` → запит зі старим JWT до `/auth/me` і `/reviews/mine/history` + повторний `/auth/login` | `401` негайно | `401` на всіх 3 запитах (спрацьовує `OnTokenValidated`) | PASS |
| 8 | Старий JWT `RestaurantAdmin` після зняття єдиного закладу | `DELETE /admin/users/{id}/restaurants/{rId}` → запит зі старим JWT до меню закладу та `/auth/me` | `401` негайно | `401` на обох запитах | PASS |
