variable "location" {
  description = <<-EOT
    Azure region for the VM and its network resources. The Azure for Students
    subscription policy only allows: uaenorth, indiasouthcentral,
    southafricanorth, koreacentral, indonesiacentral.
  EOT
  type        = string
  default     = "indiasouthcentral"

  validation {
    condition = contains(
      ["indiasouthcentral", "koreacentral", "indonesiacentral", "southafricanorth", "uaenorth"],
      var.location
    )
    error_message = "location must be one of the regions allowed by the subscription policy."
  }
}

variable "name_prefix" {
  description = "Prefix used for all resource names."
  type        = string
  default     = "centrallog"
}

variable "vm_size" {
  description = "Azure VM size (Standard_B2s: 2 vCPU, 4 GiB RAM)."
  type        = string
  default     = "Standard_B2s"
}

variable "admin_username" {
  description = "Administrator account (sudo). Used by humans only."
  type        = string
  default     = "azureuser"
}

variable "admin_ssh_public_key_path" {
  description = "Path to the administrator's SSH PUBLIC key."
  type        = string
  default     = "~/.ssh/centrallog_azure_admin.pub"
}

variable "deploy_username" {
  description = "Non-sudo account Jenkins uses to deploy (docker group only)."
  type        = string
  default     = "deploy"
}

variable "deploy_ssh_public_key_path" {
  description = "Path to the Jenkins deployment SSH PUBLIC key (generated on the university Jenkins PC)."
  type        = string
  default     = "~/.ssh/centrallog_jenkins_university.pub"
}

variable "ssh_allowed_cidrs" {
  description = "Source CIDRs allowed to reach SSH (22), e.g. [\"192.248.50.253/32\"]."
  type        = list(string)

  validation {
    condition = length(var.ssh_allowed_cidrs) > 0 && alltrue([
      for c in var.ssh_allowed_cidrs : can(cidrhost(c, 0)) && !contains(["0.0.0.0/0", "*", "Internet"], c)
    ])
    error_message = "ssh_allowed_cidrs must be a non-empty list of specific CIDRs; open-to-the-world SSH is not allowed."
  }
}

variable "http_allowed_cidrs" {
  description = "Source CIDRs allowed to reach the web application on port 80."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "vnet_address_space" {
  description = "Address space of the virtual network."
  type        = string
  default     = "10.20.0.0/16"
}

variable "subnet_address_prefix" {
  description = "Address prefix of the application subnet."
  type        = string
  default     = "10.20.1.0/24"
}

variable "os_disk_size_gb" {
  description = "OS disk size in GiB."
  type        = number
  default     = 32
}

variable "os_disk_storage_type" {
  description = "Managed disk type for the OS disk."
  type        = string
  default     = "StandardSSD_LRS"

  validation {
    condition     = contains(["Standard_LRS", "StandardSSD_LRS", "Premium_LRS"], var.os_disk_storage_type)
    error_message = "os_disk_storage_type must be Standard_LRS, StandardSSD_LRS or Premium_LRS."
  }
}

variable "app_dir" {
  description = "Application directory on the VM."
  type        = string
  default     = "/opt/centrallog"
}

variable "auto_shutdown_enabled" {
  description = "Deallocate the VM every day at auto_shutdown_time to save Azure credit."
  type        = bool
  default     = true
}

variable "auto_shutdown_time" {
  description = "Daily auto-shutdown time (HHmm, 24h)."
  type        = string
  default     = "2300"
}

variable "auto_shutdown_timezone" {
  description = "Windows time zone ID for auto-shutdown."
  type        = string
  default     = "Sri Lanka Standard Time"
}

variable "tags" {
  description = "Tags applied to every new resource."
  type        = map(string)
  default = {
    Project     = "CentralLog"
    Environment = "Development"
    ManagedBy   = "Terraform"
  }
}
