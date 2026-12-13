import { Component, OnInit, signal } from '@angular/core';
import Keycloak, { KeycloakProfile } from 'keycloak-js';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  standalone: false,
  styleUrl: './app.css'
})
export class App implements OnInit {
  protected readonly title = signal('ecom-app-angular');
  public profile = signal<KeycloakProfile | undefined>(undefined);

  constructor(public keycloak: Keycloak) {
  }

  ngOnInit() {
    if (this.keycloak.authenticated) {
      this.keycloak.loadUserProfile()
        .then(profile => this.profile.set(profile))
        .catch(err => console.log('Erreur loadUserProfile :', err));
    }
  }

  async handleLogin() {
    await this.keycloak.login({
      redirectUri: window.location.origin
    });
  }

  handleLogout() {
    this.keycloak.logout({
      redirectUri: window.location.origin
    });
  }
}
