terraform {
  required_version = ">= 1.17.2, < 2.0.0"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
  }
}

provider "azurerm" {
  features {}

  # Do not auto-register ~70 Azure resource providers on every plan/apply
  # (azurerm v4 default). The ones this configuration needs
  # (Microsoft.Compute, Microsoft.Network, Microsoft.Storage,
  # Microsoft.DevTestLab) are already registered on the subscription.
  resource_provider_registrations = "none"
}
