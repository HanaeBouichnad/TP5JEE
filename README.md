# TP5 JEE : Sécurisation d'une application micro-services avec Keycloak

Sécurisation d'une application e-commerce (backend **Spring Boot** et frontend **Angular**) avec **Keycloak** : authentification OAuth2 / OpenID Connect, tokens JWT, gestion des rôles, inscription des utilisateurs et double authentification (OTP).

Réalisé par **Hanae Bouichnad**, dans le cadre du module JEE.

---

## Architecture

```
                 +----------------------+
                 |   KEYCLOAK  :8081    |   realm : realm-emsi
                 |  utilisateurs, rôles |   client : ecom-client-ang
                 +----------------------+
                   ^                  ^
      1. login     |                  |  3. vérification de la
      (redirection)|                  |     signature du token (JWKS)
                   |                  |
 +-----------------------+   2. requête + token JWT   +--------------------------+
 |  ECOM-APP-ANGULAR     | -------------------------> |  INVENTORY-SERVICE       |
 |  :4200                |  Authorization: Bearer ... |  :8087                   |
 |  keycloak-angular,    |                            |  OAuth2 Resource Server  |
 |  guard, interceptor   | <------------------------- |  @PreAuthorize par rôle  |
 +-----------------------+        produits (JSON)     +--------------------------+
```

| Élément | Port | Rôle |
|---|---|---|
| **Keycloak** | 8081 | Serveur d'authentification : utilisateurs, rôles, émission des tokens JWT |
| **inventory-service** | 8087 | API REST des produits, sécurisée comme *Resource Server* |
| **ecom-app-angular** | 4200 | Frontend Angular connecté à Keycloak |

### Utilisateurs et rôles

| Utilisateur | Rôles | Accès |
|---|---|---|
| **user1** | `USER` | Customers |
| **user2** | `USER`, `ADMIN` | Customers et Products, avec double authentification (OTP) |
| **user3** | `USER` (rôle par défaut) | Créé par inscription depuis l'application |

---

## Technologies

- **Keycloak** (realm, client, rôles, inscription, OTP)
- **Java 17**, **Spring Boot 4**, **Spring Security**, **OAuth2 Resource Server**, **Spring Data JPA**, **H2**
- **Angular 21**, **keycloak-angular 21**, **keycloak-js 26**, **Bootstrap**

---

## 1. Configuration de Keycloak

Le client `ecom-client-ang` (client public, sans secret, avec *Standard flow*) :

![Client Keycloak](screenShots/1-keycloak-client.png)

Les rôles du realm `USER` et `ADMIN` :

![Rôles du realm](screenShots/2-keycloak-realm-roles.png)

Les utilisateurs :

![Utilisateurs](screenShots/3-keycloak-users.png)

Attribution des rôles `USER` et `ADMIN` à user2 :

![Role mapping](screenShots/4-keycloak-role-mapping-admin.png)

---

## 2. Endpoints Keycloak et obtention du token

Endpoint de génération des tokens (`/protocol/openid-connect/token`) :

![Token endpoint](screenShots/5-tokenEndpoint.png)

Endpoint des clés publiques (JWKS), utilisé par le backend pour vérifier la signature des tokens :

![JWKS URI](screenShots/6-jwksURI.png)

Les tests ont été faits avec le client HTTP d'IntelliJ et avec Postman.

**Grant type `password`** : obtention du token avec le nom d'utilisateur et le mot de passe.

![Password HTTP](screenShots/7-password.png)
![Password Postman](screenShots/7-1-password.png)

**Grant type `refresh_token`** : obtention d'un nouveau token sans se reconnecter.

![Refresh token HTTP](screenShots/8-refreshToken.png)
![Refresh token Postman](screenShots/8-1-refreshToken.png)

**Grant type `client_credentials`** : authentification de l'application elle-même, avec le secret du client.

![Client secret HTTP](screenShots/9-clientSecret.png)
![Client secret Postman](screenShots/9-1-clientSecret.png)

---

## 3. Sécurisation du backend (inventory-service)

### Configuration

`application.properties` indique où se trouve Keycloak :

```properties
spring.security.oauth2.resourceserver.jwt.issuer-uri=http://localhost:8081/realms/realm-emsi
spring.security.oauth2.resourceserver.jwt.jwk-set-uri=http://localhost:8081/realms/realm-emsi/protocol/openid-connect/certs
```

- **`SecurityConfig`** : API sans session (*stateless*), CORS, CSRF désactivé, toutes les requêtes doivent être authentifiées, tokens JWT validés par Keycloak, et `@EnableMethodSecurity` pour utiliser `@PreAuthorize`.
- **`JwtAuthConverter`** : Spring ne lit pas les rôles Keycloak par défaut. Ce convertisseur extrait les rôles de `realm_access.roles` dans le token et les transforme en autorités Spring (`USER`, `ADMIN`).

### Autorisations par rôle

```java
@GetMapping("/products")
@PreAuthorize("hasAuthority('ADMIN')")
public List<Product> getProducts() { ... }

@GetMapping("/products/{id}")
@PreAuthorize("hasAuthority('USER')")
public Product getProduct(@PathVariable String id) { ... }
```

### Tests

Requête **sans token** : **401 Unauthorized**.

![Sans token](screenShots/10-products-sans-token.png)

Requête **avec un token valide** :

![Avec token](screenShots/11-products-avec-token.png)

Endpoint `/api/auth` avec le token de user1 : les autorités extraites du token ne contiennent pas `ADMIN`.

![Auth user1](screenShots/12-auth-sans-roles.png)

`GET /api/products` avec user1, **sans le rôle ADMIN** : **403 Forbidden**.

![403 sans ADMIN](screenShots/13-products-sans-role-admin.png)

`GET /api/products` avec user2, **avec le rôle ADMIN** : **200 OK**.

![200 avec ADMIN](screenShots/14-products-avec-role-admin.png)

Endpoint `/api/auth` avec le token de user2 : `ADMIN` apparaît dans les autorités.

![Auth user2](screenShots/15-auth-avec-role-admin.png)

### Tests de `@PreAuthorize`

| Capture | Requête | Utilisateur | Résultat |
|---|---|---|---|
| 16 | `GET /api/products` | user1 (USER) | **403** |
| 17 | `GET /api/products` | user2 (ADMIN) | **200** |
| 18 | `GET /api/products/{id}` | user1 (USER) | **200** |
| 19 | `GET /api/products/{id}` | user2 (USER) | **200** |

![PreAuthorize products user1](screenShots/16-preauthorize-products-user1.png)
![PreAuthorize products user2](screenShots/17-preauthorize-products-user2.png)
![PreAuthorize product by id user1](screenShots/18-preauthorize-product-by-id-user1.png)
![PreAuthorize product by id user2](screenShots/19-preauthorize-product-by-id-user2.png)

---

## 4. Sécurisation du frontend Angular

### Adaptation à Angular 21

La vidéo du cours utilise une ancienne version de keycloak-angular. Dans la version 21, `KeycloakService` et `KeycloakAuthGuard` ont été supprimés. Le projet utilise donc la nouvelle API :

| Ancienne version (cours) | Ce projet (keycloak-angular 21) |
|---|---|
| `initializeKeycloak` + `APP_INITIALIZER` | `provideKeycloak({...})` |
| `HttpClientModule` + `KeycloakBearerInterceptor` | `provideHttpClient(withInterceptors([includeBearerTokenInterceptor]))` |
| `class AuthGuard extends KeycloakAuthGuard` | `createAuthGuard(isAccessAllowed)` (guard fonctionnel) |
| `KeycloakService` dans les composants | `Keycloak` de `keycloak-js` |
| `getUserRoles().includes('ADMIN')` | `hasRealmRole('ADMIN')` |
| `src/assets/silent-check-sso.html` | `public/silent-check-sso.html` |

Le projet Angular 21 fonctionne sans zone.js (mode *zoneless*). Les données reçues de façon asynchrone (liste des produits, profil) sont donc stockées dans des **signals**, pour que l'affichage se mette à jour.

### Configuration (`app-module.ts`)

```typescript
provideKeycloak({
  config: { url: 'http://localhost:8081', realm: 'realm-emsi', clientId: 'ecom-client-ang' },
  initOptions: {
    onLoad: 'check-sso',
    silentCheckSsoRedirectUri: window.location.origin + '/silent-check-sso.html'
  }
}),
{ provide: INCLUDE_BEARER_TOKEN_INTERCEPTOR_CONFIG, useValue: [urlCondition] },
provideHttpClient(withInterceptors([includeBearerTokenInterceptor]))
```

L'**interceptor** ajoute automatiquement `Authorization: Bearer <token>` aux requêtes vers le backend.

### Protection des routes (guard)

Le guard redirige vers la page de login si l'utilisateur n'est pas connecté, puis vérifie qu'il a les rôles demandés par la route :

```typescript
const routes: Routes = [
  { path: "products", component: Products, canActivate: [authGuard], data: { roles: ['ADMIN'] } },
  { path: "customers", component: Customers, canActivate: [authGuard], data: { roles: ['USER'] } }
];
```

La navbar affiche le nom de l'utilisateur connecté, un bouton **Login** sinon, et cache le lien **Products** aux utilisateurs sans le rôle `ADMIN`.

### Les 3 niveaux de protection

1. **Navbar** : le lien Products est caché aux utilisateurs sans `ADMIN` (confort d'utilisation).
2. **Guard Angular** : la page `/products` est bloquée, même en tapant l'URL directement.
3. **Backend Spring** (`@PreAuthorize`) : les données sont refusées avec un 403. C'est la vraie sécurité.

### Captures

Page d'inscription de Keycloak, accessible depuis la page de login :

![Page d'inscription](screenShots/20-angular-page-register-keycloak.png)

Page de connexion de Keycloak, affichée en cliquant sur **Login** ou sur une page protégée :

![Page de login](screenShots/21-angular-page-login-keycloak.png)

user1 connecté : il n'a pas le rôle `ADMIN`, le lien **Products** n'apparaît pas.

![user1 connecté](screenShots/22-angular-user1-connecte.png)

user2 connecté : il a le rôle `ADMIN` et voit la liste des produits.

![user2 connecté](screenShots/23-angular-user2-connecte.png)

---

## 5. Inscription des utilisateurs

L'inscription est activée dans **Realm settings > Login > User registration**. Le rôle `USER` est ajouté aux rôles par défaut, pour que chaque nouvel utilisateur le reçoive automatiquement :

![Rôles par défaut](screenShots/24-user-regstration-keycloak.png)

user3, créé depuis la page d'inscription, est connecté avec le rôle `USER` : il accède à Customers, mais pas à Products.

![user3 connecté](screenShots/25-angular-user3-connecte.png)

---

## 6. Double authentification (OTP)

Dans la fiche de user2, l'action requise **Configure OTP** est ajoutée (**Users > user2 > Required user actions**). À sa prochaine connexion, Keycloak lui demande de scanner un QR code avec une application d'authentification (Google Authenticator, FreeOTP…) :

![Configuration OTP](screenShots/26-OTP-double-authentification-user2-keycloak.png)

Ensuite, à chaque connexion, user2 doit saisir le code à usage unique (**One-time code**) généré par l'application :

![Connexion avec OTP](screenShots/27-user2-double-authentification.png)

---

## Lancer le projet

### Ordre de démarrage

1. **Keycloak** sur le port 8081
2. **inventory-service** (port 8087)
3. **ecom-app-angular** : `npm install` puis `ng serve` (port 4200)

### URLs utiles

| URL | Description |
|---|---|
| http://localhost:8081 | Console d'administration Keycloak |
| http://localhost:8087/api/products | API des produits (token requis) |
| http://localhost:8087/api/auth | Informations sur l'utilisateur authentifié |
| http://localhost:4200 | Application Angular |
