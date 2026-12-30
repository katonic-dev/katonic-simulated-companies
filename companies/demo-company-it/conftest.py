"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_agent_it_how_to_and_policy_qa.py",
    "tests/test_scenarios_page.py",
    "tests/test_servicedesk.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_application_access_request_preparation.py",
    "tests/test_workflow_steps_backup_failure_review.py",
    "tests/test_workflow_steps_business_system_access_review_preparation.py",
    "tests/test_workflow_steps_cloud_commitment_purchase_brief.py",
    "tests/test_workflow_steps_cloud_cost_anomaly_note.py",
    "tests/test_workflow_steps_cloud_cost_showback_report.py",
    "tests/test_workflow_steps_cloud_rightsizing_list.py",
    "tests/test_workflow_steps_contractor_account_expiry_review.py",
    "tests/test_workflow_steps_credential_reset_request_check.py",
    "tests/test_workflow_steps_device_compliance_exception_list.py",
    "tests/test_workflow_steps_end_of_support_and_refresh_list.py",
    "tests/test_workflow_steps_infrastructure_alert_digest.py",
    "tests/test_workflow_steps_it_asset_register_reconciliation.py",
    "tests/test_workflow_steps_it_change_request_quality_check.py",
    "tests/test_workflow_steps_it_change_risk_check.py",
    "tests/test_workflow_steps_it_control_evidence_pack.py",
    "tests/test_workflow_steps_it_incident_investigation_brief.py",
    "tests/test_workflow_steps_it_knowledge_article_draft.py",
    "tests/test_workflow_steps_it_knowledge_gap_report.py",
    "tests/test_workflow_steps_it_major_incident_update_draft.py",
    "tests/test_workflow_steps_it_post_change_review.py",
    "tests/test_workflow_steps_it_post_incident_review_draft.py",
    "tests/test_workflow_steps_it_problem_record_proposal.py",
    "tests/test_workflow_steps_it_root_cause_analysis_draft.py",
    "tests/test_workflow_steps_it_service_level_report.py",
    "tests/test_workflow_steps_joiner_access_and_device_pack.py",
    "tests/test_workflow_steps_leaver_access_and_asset_checklist.py",
    "tests/test_workflow_steps_mover_access_change_pack.py",
    "tests/test_workflow_steps_patch_deployment_plan.py",
    "tests/test_workflow_steps_service_desk_breach_risk_list.py",
    "tests/test_workflow_steps_service_desk_reply_draft.py",
    "tests/test_workflow_steps_service_desk_ticket_triage.py",
    "tests/test_workflow_steps_software_licence_position.py",
    "tests/test_workflow_steps_software_licence_reclamation_list.py",
    "tests/test_workflow_steps_software_renewal_usage_brief.py",
    "tests/test_workflow_steps_ticket_resolution_notes_draft.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_built_so_far_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_one_company.py": [
        "test_no_id_and_no_prefix_is_shared_with_another_service_of_the_company",
        "test_the_people_only_it_names_have_ids_demo_company_does_not_use",
        "test_the_register_is_demo_companys_register"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
